import sharp from 'sharp';
import path from 'path';
import fs from 'fs/promises';
import opentype from 'opentype.js';
import type { WatermarkConfig, FrameConfig } from '../types/index.js';
import { generateExifWatermarkText } from './exifReader.js';

// 字体缓存，避免重复加载
const fontCache = new Map<string, opentype.Font>();

// 加载字体文件（带缓存）
async function loadFont(fontPath: string): Promise<opentype.Font | null> {
  const fullPath = path.join(process.cwd(), fontPath);
  if (fontCache.has(fullPath)) {
    return fontCache.get(fullPath)!;
  }
  try {
    const buffer = await fs.readFile(fullPath);
    const font = opentype.parse(buffer.buffer as ArrayBuffer);
    fontCache.set(fullPath, font);
    return font;
  } catch (error) {
    console.error('加载字体文件失败:', fullPath, error);
    return null;
  }
}

// 使用 opentype.js 将文字转为 SVG path，精确匹配前端 translate(-xPct%, -yPct%)
function textToSvgPath(
  font: opentype.Font,
  text: string,
  fontSize: number,
  x: number,
  y: number,
  xPercent: number,
  yPercent: number,
): string {
  const pathObj = font.getPath(text, 0, 0, fontSize);
  const bbox = pathObj.getBoundingBox();
  const textWidth = bbox.x2 - bbox.x1;
  const textHeight = bbox.y2 - bbox.y1;

  // 精确匹配 CSS translate(-xPct%, -yPct%):
  // 将文字中位于 (xPct% * textWidth, yPct% * textHeight) 的点对齐到 (x, y)
  // penX 是 opentype 画笔起始 x（getPath 参数），文字左边界 = penX + bbox.x1
  // 所以: penX + bbox.x1 = x - (xPercent/100) * textWidth
  //      penX = x - (xPercent/100) * textWidth - bbox.x1
  const penX = x - (xPercent / 100) * textWidth - bbox.x1;

  // 垂直方向：baseline 在 penY，文字顶端 = penY + bbox.y1（bbox.y1 为负值）
  // 文字顶端应在: y - (yPercent/100) * textHeight
  // penY + bbox.y1 = y - (yPercent/100) * textHeight
  // penY = y - (yPercent/100) * textHeight - bbox.y1
  const penY = y - (yPercent / 100) * textHeight - bbox.y1;

  const finalPath = font.getPath(text, penX, penY, fontSize);
  return finalPath.toPathData(2);
}

// 提取图片区域的主色调
async function extractDominantColor(
  imageSource: string | Buffer,
  top: number,
  left: number,
  width: number,
  height: number
): Promise<string> {
  try {
    const s = typeof imageSource === 'string' ? sharp(imageSource).rotate() : sharp(imageSource);
    const { data } = await s
      .extract({ top, left, width, height })
      .resize(50, 50, { fit: 'cover' }) // 缩小以加快处理速度
      .raw()
      .toBuffer({ resolveWithObject: true });

    // 计算平均颜色
    let r = 0, g = 0, b = 0;
    const pixelCount = data.length / 3;
    
    for (let i = 0; i < data.length; i += 3) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    
    r = Math.round(r / pixelCount);
    g = Math.round(g / pixelCount);
    b = Math.round(b / pixelCount);
    
    return `rgb(${r}, ${g}, ${b})`;
  } catch (error) {
    console.error('提取颜色失败:', error);
    return 'rgb(255, 255, 255)';
  }
}

// 生成边框背景
async function generateFrameBackground(
  width: number,
  height: number,
  frameConfig: Omit<FrameConfig, 'type'>,
  originalImageSource: string | Buffer,
  originalImageWidth: number,
  originalImageHeight: number
): Promise<Buffer> {
  const {
    colorType,
    solidColor,
    gradientStart,
    gradientEnd,
    gradientDirection,
    blurAmount,
  } = frameConfig;

  // 根据颜色类型生成背景
  if (colorType === 'blur') {
    // 模糊背景：将原图放大并模糊作为边框底面
    const scaleRatio = Math.max(width / originalImageWidth, height / originalImageHeight) * 1.2;
    const targetW = Math.round(originalImageWidth * scaleRatio);
    const targetH = Math.round(originalImageHeight * scaleRatio);
    
    // 确保 blur sigma 在 sharp 要求的有效范围内(0.3-1000)
    let safeBlur = blurAmount || 20;
    if (safeBlur > 1000) safeBlur = 1000;
    if (safeBlur < 0.3) safeBlur = 0.3;

    const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);
    const blurredImage = await s
      .resize(targetW, targetH, { fit: 'cover' })
      .blur(safeBlur) 
      .extract({
        left: Math.max(0, Math.floor((targetW - width) / 2)),
        top: Math.max(0, Math.floor((targetH - height) / 2)),
        width: width,
        height: height
      })
      .png()
      .toBuffer();
    
    return blurredImage;
  } else if (colorType === 'gradient') {
    // 渐变背景：自动提取或使用指定颜色
    let start = gradientStart || '#ffffff';
    let end = gradientEnd || '#f0f0f0';
    
    // 检查是否标记为自动提取，或者颜色为空/默认值
    const shouldAutoExtract = frameConfig.gradientAutoExtract || 
      !gradientStart || 
      !gradientEnd ||
      (gradientStart === '#ffffff' && gradientEnd === '#f0f0f0');
    
    if (shouldAutoExtract) {
      console.log('🎨 自动提取图片渐变颜色...');
      // 提取上半部的颜色（取上部1/4区域）
      const topHeight = Math.floor(originalImageHeight / 4);
      start = await extractDominantColor(
        originalImageSource,
        0,
        0,
        originalImageWidth,
        topHeight
      );
      
      // 提取下半部的颜色（取下部1/4区域）
      const bottomHeight = Math.floor(originalImageHeight / 4);
      end = await extractDominantColor(
        originalImageSource,
        originalImageHeight - bottomHeight,
        0,
        originalImageWidth,
        bottomHeight
      );
      console.log('✓ 提取完成:', { start, end });
    }
    
    const direction = gradientDirection || 'vertical';
    
    let x1 = '0%', y1 = '0%', x2 = '0%', y2 = '100%';
    if (direction === 'horizontal') {
      x1 = '0%'; y1 = '0%'; x2 = '100%'; y2 = '0%';
    } else if (direction === 'diagonal') {
      x1 = '0%'; y1 = '0%'; x2 = '100%'; y2 = '100%';
    }

    const gradientSvg = `
      <svg width="${width}" height="${height}">
        <defs>
          <linearGradient id="grad" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">
            <stop offset="0%" style="stop-color:${start};stop-opacity:1" />
            <stop offset="100%" style="stop-color:${end};stop-opacity:1" />
          </linearGradient>
        </defs>
        <rect width="${width}" height="${height}" fill="url(#grad)" />
      </svg>
    `;
    return await sharp(Buffer.from(gradientSvg)).png().toBuffer();
  } else {
    // 纯色背景
    let bgColor = '#ffffff';
    if (colorType === 'black') bgColor = '#000000';
    else if (colorType === 'solid') bgColor = solidColor || '#ffffff';
    
    return await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: bgColor,
      },
    }).png().toBuffer();
  }
}

// (getFontBase64 已移除，改用 opentype.js 直接将文字转为 SVG path)

// 应用水印到图片
export async function applyWatermark(
  imagePath: string,
  outputPath: string,
  watermarks: WatermarkConfig[],
  frame?: { width: number; color: string } | Omit<FrameConfig, 'type'>
): Promise<void> {
  try {
    // 处理 EXIF 旋转后的真实可视宽高
    let pipeline = sharp(imagePath).rotate();
    const metadata = await pipeline.metadata();
    
    if (!metadata.width || !metadata.height) {
      throw new Error('Invalid image metadata');
    }

    const rotated = (metadata.orientation || 0) >= 5;
    const originalImageWidth = rotated ? metadata.height : metadata.width;
    const originalImageHeight = rotated ? metadata.width : metadata.height;

    let imageWidth = originalImageWidth;
    let imageHeight = originalImageHeight;
    
    // 边框偏移量（如果有边框，水印位置需要加上偏移）
    let frameOffsetX = 0;
    let frameOffsetY = 0;

    // 检查是否有增强边框配置
    const hasEnhancedFrame = frame && 'colorType' in frame;
    
    // 合成数组，集中一次性调用以避免互相覆盖
    const compositeImages: any[] = [];
    
    // 为了无损合成相框，我们将原始图片解析为包含元数据的无损 PNG 缓存
    // 这避免了多次 JPEG 转换导致的清晰度下降，也保证了 Alpha 通道
    const originalImageLosslessBuffer = await pipeline.withMetadata().png().toBuffer();

    // 如果有边框，先添加边框
    if (frame) {
      if (hasEnhancedFrame) {
        // 增强边框
        const frameConfig = frame as Omit<FrameConfig, 'type'>;
        
        // 计算实际边框宽度（使用百分比）
        const topWidthPercent = frameConfig.topWidth || 5;
        const bottomWidthPercent = frameConfig.bottomWidth || 15;
        const sideWidthPercent = frameConfig.sideWidth || 5;
        
        const topWidth = Math.round((topWidthPercent / 100) * imageHeight);
        const bottomWidth = Math.round((bottomWidthPercent / 100) * imageHeight);
        const sideWidth = Math.round((sideWidthPercent / 100) * imageWidth);
        
        console.log(`🖼️ 边框宽度: 上${topWidthPercent}%=${topWidth}px, 下${bottomWidthPercent}%=${bottomWidth}px, 侧${sideWidthPercent}%=${sideWidth}px`);
        const newWidth = imageWidth + sideWidth * 2;
        const newHeight = imageHeight + topWidth + bottomWidth;

        // 生成边框背景
        const frameBackground = await generateFrameBackground(
          newWidth,
          newHeight,
          frameConfig,
          originalImageLosslessBuffer, // 传入缓冲避免重复读取和处理
          imageWidth,
          imageHeight
        );

        // 将生成的背景作为我们处理的基底 (pipeline)
        pipeline = sharp(frameBackground);

        // 如果有圆角，给原始图片应用圆角蒙版
        let imageToComposite = originalImageLosslessBuffer;
        const radiusPercent = frameConfig.borderRadius || 0;
        if (radiusPercent > 0) {
          const origW = imageWidth; // 此时还是原始图片尺寸
          const origH = imageHeight;
          const minSide = Math.min(origW, origH);
          const radius = Math.round((radiusPercent / 100) * minSide);
          
          // 创建圆角矩形 SVG 蒙版
          const roundedMaskSvg = `<svg width="${origW}" height="${origH}">
            <rect x="0" y="0" width="${origW}" height="${origH}" rx="${radius}" ry="${radius}" fill="white"/>
          </svg>`;
          
          // 用 dest-in 混合模式裁剪圆角
          imageToComposite = await sharp(originalImageLosslessBuffer)
            .composite([{
              input: Buffer.from(roundedMaskSvg),
              blend: 'dest-in',
            }])
            .png()
            .toBuffer();
          
          console.log(`🔲 圆角: ${radiusPercent}% = ${radius}px`);
        }

        // 把原始图片贴在基底之上
        compositeImages.push({
          input: imageToComposite,
          top: topWidth,
          left: sideWidth,
        });

        // 记录边框偏移量
        frameOffsetX = sideWidth;
        frameOffsetY = topWidth;

        imageWidth = newWidth;
        imageHeight = newHeight;
      } else {
        // 简单边框（向后兼容）
        const simpleFrame = frame as { width: number; color: string };
        const frameWidth = simpleFrame.width;
        const newWidth = imageWidth + frameWidth * 2;
        const newHeight = imageHeight + frameWidth * 2;

        const whiteBackground = await sharp({
          create: {
            width: newWidth,
            height: newHeight,
            channels: 4,
            background: simpleFrame.color || '#ffffff',
          },
        }).png().toBuffer();

        // 将生成的背景作为我们处理的基底 (pipeline)
        pipeline = sharp(whiteBackground);

        // 把原始图片贴在基底之上
        compositeImages.push({
          input: originalImageLosslessBuffer,
          top: frameWidth,
          left: frameWidth,
        });

        frameOffsetX = frameWidth;
        frameOffsetY = frameWidth;
        
        imageWidth = newWidth;
        imageHeight = newHeight;
      }
    } else {
      // 没有相框，只压水印。pipeline 不需要改变，但我们需要以无质量损失的 originalImageLosslessBuffer 进 composite
      pipeline = sharp(originalImageLosslessBuffer);
    }

    // 处理每个水印
    for (const watermark of watermarks) {
      if (watermark.type === 'text') {
        const fontSizePercent = watermark.fontSize || 3;
        const fontSize = Math.round((fontSizePercent / 100) * originalImageWidth);
        const fontWeight = watermark.fontWeight || 'normal';
        const color = watermark.color || '#ffffff';
        let text = watermark.content || '';
        
        // 如果是EXIF水印，生成EXIF文本
        if (watermark.subType === 'exif' && watermark.exifConfig) {
          text = await generateExifWatermarkText(
            imagePath,
            watermark.exifConfig.fields,
            watermark.exifConfig.separator
          );
        }
        
        const fontFamily = watermark.fontFamily || 'Arial';
        
        // 计算实际位置（使用原始图片尺寸和边框偏移）
        const x = Math.round((watermark.x / 100) * originalImageWidth + frameOffsetX);
        const y = Math.round((watermark.y / 100) * originalImageHeight + frameOffsetY);
        
        // 尝试用 opentype.js 加载自定义字体
        let font: opentype.Font | null = null;
        if (watermark.fontPath) {
          font = await loadFont(watermark.fontPath);
        }
        
        let textSvg: Buffer;
        
        if (font) {
          // 使用 opentype.js 精确渲染，匹配前端 translate(-x%, -y%)
          const pathData = textToSvgPath(font, text, fontSize, x, y, watermark.x, watermark.y);
          textSvg = Buffer.from(
            `<svg width="${imageWidth}" height="${imageHeight}" xmlns="http://www.w3.org/2000/svg">
              <path d="${pathData}" fill="${color}" opacity="${watermark.opacity}"/>
            </svg>`
          );
        } else {
          // 回退到 SVG text 元素（使用系统字体）
          // 估算字符宽度来近似 translate(-x%, -y%) 的连续定位
          const escapedText = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
          
          // 估算文字宽高（Latin≈0.55×fontSize/char, 高≈fontSize）
          const estimatedCharWidth = [...text].some(c => c.charCodeAt(0) > 255) ? fontSize : fontSize * 0.55;
          const estimatedTextWidth = text.length * estimatedCharWidth;
          const estimatedTextHeight = fontSize;
          const svgX = Math.round(x - (watermark.x / 100) * estimatedTextWidth);
          const svgY = Math.round(y - (watermark.y / 100) * estimatedTextHeight - estimatedTextHeight * 0.2);
          
          textSvg = Buffer.from(
            `<svg width="${imageWidth}" height="${imageHeight}" xmlns="http://www.w3.org/2000/svg">
              <text
                x="${svgX}"
                y="${svgY}"
                text-anchor="start"
                dominant-baseline="hanging"
                fill="${color}"
                font-size="${fontSize}px"
                font-family="'${fontFamily}', Arial, sans-serif"
                font-weight="${fontWeight}"
                opacity="${watermark.opacity}"
              >${escapedText}</text>
            </svg>`
          );
        }

        compositeImages.push({
          input: await sharp(textSvg).png().toBuffer(),
          top: 0,
          left: 0,
        });
      } else if (watermark.type === 'image' && watermark.imageUrl) {
        // 图片水印处理
        const watermarkPath = path.join(process.cwd(), watermark.imageUrl);
        
        // 容器尺寸（匹配前端 width%/height% 容器）
        const containerWidth = Math.round(((watermark.width ?? 20) / 100) * originalImageWidth);
        const containerHeight = Math.round(((watermark.height ?? 20) / 100) * originalImageHeight);
        
        // 容器锚点像素坐标（加边框偏移）
        const x = Math.round((watermark.x / 100) * originalImageWidth + frameOffsetX);
        const y = Math.round((watermark.y / 100) * originalImageHeight + frameOffsetY);
        
        // 容器左上角位置，匹配前端 translate(-x%, -y%) 作用于容器本身
        const containerLeft = Math.round(x - (watermark.x / 100) * containerWidth);
        const containerTop = Math.round(y - (watermark.y / 100) * containerHeight);
        
        // 处理水印图片
        let watermarkBuffer = sharp(watermarkPath);
        
        // 使用 fit: inside 缩放至容器内（匹配前端 object-contain）
        watermarkBuffer = watermarkBuffer.resize(containerWidth, containerHeight, {
          fit: 'inside',
        });
        
        // 应用透明度
        if (watermark.opacity !== undefined && watermark.opacity < 1) {
          watermarkBuffer = watermarkBuffer.ensureAlpha().composite([{
            input: Buffer.from([255, 255, 255, Math.round(watermark.opacity * 255)]),
            raw: { width: 1, height: 1, channels: 4 },
            tile: true,
            blend: 'dest-in',
          }]);
        }

        const processedWatermark = await watermarkBuffer.toBuffer();
        const watermarkMeta = await sharp(processedWatermark).metadata();
        const finalWidth = watermarkMeta.width ?? containerWidth;
        const finalHeight = watermarkMeta.height ?? containerHeight;

        // object-contain 居中偏移（匹配前端 object-contain 在容器内居中）
        const paddingLeft = Math.round((containerWidth - finalWidth) / 2);
        const paddingTop = Math.round((containerHeight - finalHeight) / 2);

        compositeImages.push({
          input: processedWatermark,
          top: containerTop + paddingTop,
          left: containerLeft + paddingLeft,
        });
      }
    }

    // 合成最终图片
    if (compositeImages.length > 0) {
      await pipeline.composite(compositeImages).withMetadata().toFile(outputPath);
    } else {
      await pipeline.withMetadata().toFile(outputPath);
    }
  } catch (error) {
    console.error('Error applying watermark:', error);
    throw error;
  }
}

// 生成缩略图
export async function generateThumbnail(
  imagePath: string,
  outputPath: string,
  width: number = 400
): Promise<void> {
  await sharp(imagePath)
    .resize(width, null, { fit: 'inside' })
    .toFile(outputPath);
}

// 生成模板预览图（渲染水印后缩放到 max 800px）
export async function generateTemplatePreview(
  imagePath: string,
  watermarks: WatermarkConfig[],
  frame?: Omit<FrameConfig, 'type'>,
  maxWidth: number = 800
): Promise<{ buffer: Buffer; width: number; height: number }> {
  const tmpPath = path.join(process.cwd(), 'uploads', 'templates', `tmp_preview_${Date.now()}.png`);

  try {
    await applyWatermark(imagePath, tmpPath, watermarks, frame);
    const { data: buffer, info } = await sharp(tmpPath)
      .resize(maxWidth, null, { fit: 'inside' })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { buffer, width: info.width, height: info.height };
  } finally {
    // 清理临时文件
    try { await fs.unlink(tmpPath); } catch {}
  }
}

// 压缩图片
export async function compressImage(
  inputPath: string,
  outputPath: string,
  quality: number = 90
): Promise<void> {
  const ext = path.extname(outputPath).toLowerCase();
  
  let image = sharp(inputPath);

  if (ext === '.jpg' || ext === '.jpeg') {
    await image.jpeg({ quality }).toFile(outputPath);
  } else if (ext === '.png') {
    await image.png({ quality }).toFile(outputPath);
  } else if (ext === '.webp') {
    await image.webp({ quality }).toFile(outputPath);
  } else {
    await image.toFile(outputPath);
  }
}
