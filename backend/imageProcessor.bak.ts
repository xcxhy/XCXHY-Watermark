import sharp from 'sharp';
import path from 'path';
import fs from 'fs/promises';
import type { WatermarkConfig, FrameConfig } from '../types/index.js';
import { generateExifWatermarkText } from './exifReader.js';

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
    const s = typeof originalImageSource === 'string' ? sharp(originalImageSource).rotate() : sharp(originalImageSource);
    const blurredImage = await s
      .resize(
        Math.round(originalImageWidth * scaleRatio),
        Math.round(originalImageHeight * scaleRatio),
        { fit: 'cover' }
      )
      .blur(blurAmount || 20) // 增加默认模糊度
      .extract({
        left: Math.round((originalImageWidth * scaleRatio - width) / 2),
        top: Math.round((originalImageHeight * scaleRatio - height) / 2),
        width: width,
        height: height
      })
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
    return Buffer.from(gradientSvg);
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

// 将字体文件转换为 base64 以嵌入 SVG
async function getFontBase64(fontPath: string): Promise<string> {
  try {
    const fullPath = path.join(process.cwd(), fontPath);
    const fontBuffer = await fs.readFile(fullPath);
    const base64 = fontBuffer.toString('base64');
    const extension = path.extname(fontPath).toLowerCase();
    const format = extension === '.ttf' ? 'truetype' : 'opentype';
    return `data:font/${format};base64,${base64}`;
  } catch (error) {
    console.error('读取字体文件失败:', error);
    return '';
  }
}

// 应用水印到图片
export async function applyWatermark(
  imagePath: string,
  outputPath: string,
  watermarks: WatermarkConfig[],
  frame?: { width: number; color: string } | Omit<FrameConfig, 'type'>
): Promise<void> {
  try {
    // 读取原始图片
    const sourceImageBuffer = await sharp(imagePath).rotate().toBuffer();
    let image = sharp(sourceImageBuffer);
    const metadata = await image.metadata();
    
    if (!metadata.width || !metadata.height) {
      throw new Error('Invalid image metadata');
    }

    let imageWidth = metadata.width;
    let imageHeight = metadata.height;
    
    // 保存原始尺寸，用于计算水印位置和大小（百分比基准）
    const originalImageWidth = metadata.width;
    const originalImageHeight = metadata.height;
    
    // 边框偏移量（如果有边框，水印位置需要加上偏移）
    let frameOffsetX = 0;
    let frameOffsetY = 0;

    // 检查是否有增强边框配置
    const hasEnhancedFrame = frame && 'colorType' in frame;
    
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

        // 生成边框背景（传入原始图片尺寸）
        const frameBackground = await generateFrameBackground(
          newWidth,
          newHeight,
          frameConfig,
          sourceImageBuffer,
          imageWidth,
          imageHeight
        );

        // 将原图合成到边框背景上
        image = sharp(frameBackground).composite([
          {
            input: sourceImageBuffer,
            top: topWidth,
            left: sideWidth,
          },
        ]);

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
            channels: 3,
            background: simpleFrame.color || '#ffffff',
          },
        }).jpeg().toBuffer();

        image = sharp(whiteBackground).composite([
          {
            input: sourceImageBuffer,
            top: frameWidth,
            left: frameWidth,
          },
        ]);

        imageWidth = newWidth;
        imageHeight = newHeight;
      }
    }

    // 处理每个水印
    const compositeImages: any[] = [];

    for (const watermark of watermarks) {
      if (watermark.type === 'text') {
        // 文字水印处理
        // fontSize 现在是百分比，默认 3% 的图片宽度
        // 注意：使用原始图片宽度作为基准，而不是加边框后的宽度
        const fontSizePercent = watermark.fontSize || 3;
        const fontSize = Math.round((fontSizePercent / 100) * originalImageWidth);
        console.log(`🔤 字体大小: ${fontSizePercent}% -> ${fontSize}px (原始图片宽度: ${originalImageWidth}px)`);
        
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

        // 如果有自定义字体路径，嵌入字体
        let fontFaceStyle = '';
        if (watermark.fontPath) {
          const fontBase64 = await getFontBase64(watermark.fontPath);
          if (fontBase64) {
            fontFaceStyle = `
              @font-face {
                font-family: '${fontFamily}';
                src: url('${fontBase64}');
              }
            `;
          }
        }

        // 创建文字SVG
        const textSvg = Buffer.from(
          `<svg width="${imageWidth}" height="${imageHeight}">
            <style>
              ${fontFaceStyle}
              .text { 
                fill: ${color}; 
                font-size: ${fontSize}px; 
                font-family: '${fontFamily}', Arial, sans-serif; 
                font-weight: ${fontWeight};
                opacity: ${watermark.opacity};
              }
            </style>
              <text x="${x}" y="${y}" class="text" text-anchor="middle" dominant-baseline="middle" alignment-baseline="middle">${text}</text>
            </svg>`
          );

          compositeImages.push({
            input: textSvg,
            top: 0,
            left: 0,
          });
        } else if (watermark.type === 'image' && watermark.imageUrl) {
          // 图片水印处理
          const watermarkPath = path.join(process.cwd(), watermark.imageUrl);
          
          // 计算实际尺寸和位置（使用原始图片尺寸和边框偏移）
          const width = watermark.width
          ? Math.round((watermark.width / 100) * originalImageWidth)
          : undefined;
        const height = watermark.height
          ? Math.round((watermark.height / 100) * originalImageHeight)
          : undefined;
        const x = Math.round((watermark.x / 100) * originalImageWidth + frameOffsetX);
        const y = Math.round((watermark.y / 100) * originalImageHeight + frameOffsetY);

        // 处理水印图片
        let watermarkBuffer = sharp(watermarkPath);
        
        let finalWidth = 0;
        let finalHeight = 0;

        if (width || height) {
          watermarkBuffer = watermarkBuffer.resize(width, height, {
            fit: 'inside', // inside is better to avoid padding
          });
        }
        
        // 应用透明度
        if (watermark.opacity !== undefined && watermark.opacity < 1) {
          watermarkBuffer = watermarkBuffer.ensureAlpha().composite([
            {
              input: Buffer.from([255, 255, 255, Math.round(watermark.opacity * 255)]),
              raw: { width: 1, height: 1, channels: 4 },
              tile: true,
              blend: 'dest-in'
            }
          ]);
        }

        const processedWatermark = await watermarkBuffer.toBuffer();
        const watermarkMeta = await sharp(processedWatermark).metadata();
        finalWidth = watermarkMeta.width || width || 0;
        finalHeight = watermarkMeta.height || height || 0;

        compositeImages.push({
          input: processedWatermark,
          top: Math.round(y - finalHeight / 2),
          left: Math.round(x - finalWidth / 2),
        });
      }
    }

    // 合成最终图片
    if (compositeImages.length > 0) {
      await image
        .composite(compositeImages)
        .toFile(outputPath);
    } else {
      await image.toFile(outputPath);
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
