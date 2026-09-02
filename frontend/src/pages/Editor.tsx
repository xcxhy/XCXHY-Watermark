import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Save, Download, Upload, Type, Image as ImageIcon, Frame } from 'lucide-react';
import { useEditorStore } from '@/store/editorStore';
import { useAuthStore } from '@/store/authStore';
import { useToast } from '@/components/Toast';
import { imageApi } from '@/api/image';
import { templateApi } from '@/api/template';
import { fontApi } from '@/api/font';
import { watermarkApi } from '@/api/watermark';
import ExifSelector from '@/components/ExifSelector';
import type { Font, ExifField } from '@/types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5001';

type WatermarkCategory = 'text' | 'image' | 'frame';
type TextWatermarkType = 'custom' | 'exif';

export default function Editor() {
  const location = useLocation();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const { toast } = useToast();
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [templateDescInput, setTemplateDescInput] = useState('');
  const [templateIsPublic, setTemplateIsPublic] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [imageSize, setImageSize] = useState<{width: number; height: number} | null>(null);
  const [displaySize, setDisplaySize] = useState<{width: number; height: number} | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  
  // 水印类型选择
  const [watermarkCategory, setWatermarkCategory] = useState<WatermarkCategory>('text');
  const [textWatermarkType, setTextWatermarkType] = useState<TextWatermarkType>('custom');
  
  // 自定义文本水印
  const [textInput, setTextInput] = useState('');
  const [fontSize, setFontSize] = useState(3); // 百分比，相对于图片宽度
  const [textColor, setTextColor] = useState('#ffffff');
  const [opacity, setOpacity] = useState(0.8);
  const [fonts, setFonts] = useState<Font[]>([]);
  const [selectedFont, setSelectedFont] = useState<Font | null>(null);
  const [loadedFonts, setLoadedFonts] = useState<Set<string>>(new Set());
  
  // EXIF水印
  const DEFAULT_EXIF_VALUES: Record<string, string> = {
    Make: 'Lumix',
    Model: 'S5 II',
    LensMake: 'Lumix',
    LensModel: '70-200 F2.8',
    FNumber: 'F4',
    ExposureTime: '1/100s',
    ISO: 'ISO 100',
    FocalLength: '100mm',
    DateTimeOriginal: new Date().toLocaleDateString('zh-CN'),
    Artist: 'XCXHY',
    Copyright: '© XCXHY',
  };
  const ALL_EXIF_FIELDS: ExifField[] = ['Make', 'Model', 'LensMake', 'LensModel', 'FNumber', 'ExposureTime', 'ISO', 'FocalLength', 'DateTimeOriginal', 'Artist', 'Copyright'];
  const [exifFields, setExifFields] = useState<Record<ExifField, string | null>>(
    Object.fromEntries(ALL_EXIF_FIELDS.map(f => [f, DEFAULT_EXIF_VALUES[f]])) as any
  );
  const [exifLabels, setExifLabels] = useState<Record<ExifField, string>>(DEFAULT_EXIF_VALUES as any);
  const [selectedExifFields, setSelectedExifFields] = useState<ExifField[]>([]);
  const [exifSeparator, setExifSeparator] = useState(' | ');
  const [exifDataLoaded, setExifDataLoaded] = useState(false);
  const [exifLoading, setExifLoading] = useState(false);
  
  // 增强的边框配置
  const [frameColorType, setFrameColorType] = useState<'white' | 'black' | 'solid' | 'gradient' | 'blur'>('blur');
  const [frameSolidColor, setFrameSolidColor] = useState('#ffffff');
  const [frameGradientStart, setFrameGradientStart] = useState('#ffffff');
  const [frameGradientEnd, setFrameGradientEnd] = useState('#f0f0f0');
  const [frameGradientDirection, setFrameGradientDirection] = useState<'vertical' | 'horizontal' | 'diagonal'>('vertical');
  const [frameBlurAmount, setFrameBlurAmount] = useState(100);
  const [frameTopWidth, setFrameTopWidth] = useState(5); // 百分比：5%
  const [frameBottomWidth, setFrameBottomWidth] = useState(15); // 百分比：15%
  const [frameSideWidth, setFrameSideWidth] = useState(5); // 百分比：5%
  const [frameBorderRadius, setFrameBorderRadius] = useState(5); // 百分比：5%
  const [frameShadow, setFrameShadow] = useState<'none' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'all'>('none');
  const [frameShadowBlur, setFrameShadowBlur] = useState(2); // 百分比：2%
  const [frameShadowColor, setFrameShadowColor] = useState('#000000');
  
  // 自动提取的渐变颜色
  const [autoGradientColors, setAutoGradientColors] = useState<{start: string, end: string} | null>(null);
  
  // 水印库
  const [logoWatermarks, setLogoWatermarks] = useState<Array<{
    filename: string;
    url: string;
    size: number;
    createdAt: string;
  }>>([]);
  const [signatureWatermarks, setSignatureWatermarks] = useState<Array<{
    filename: string;
    url: string;
    size: number;
    createdAt: string;
  }>>([]);
  const [imageWatermarkTab, setImageWatermarkTab] = useState<'logo' | 'signature'>('logo');
  const [showFontDropdown, setShowFontDropdown] = useState(false);
  const [selectedFontFamily, setSelectedFontFamily] = useState<Font | null>(null); // 选中的字体家族（保持完整，含 files）
  const [selectedFontVariant, setSelectedFontVariant] = useState<string | null>(null); // 当前选中的变体 path
  
  // 导出目录
  const [exportDirHandle, setExportDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [exportDirName, setExportDirName] = useState<string>(localStorage.getItem('exportDirName') || '');

  // 图片水印预览
  const [previewImageWatermark, setPreviewImageWatermark] = useState<{
    imageUrl: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  
  const [selectedWatermarkIndex, setSelectedWatermarkIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const watermarkInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const { 
    currentImage, 
    watermarks, 
    setCurrentImage, 
    addWatermark,
    updateWatermark,
    removeWatermark,
    setWatermarks,
  } = useEditorStore();

  // 从模板市场跳转过来时，加载模板配置
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const fromTemplateId = params.get('from-template');
    if (!fromTemplateId) return;

    templateApi.getTemplate(fromTemplateId).then((template) => {
      if (!template) return;

      const loadedWatermarks = [...(template.config.watermarks || [])];
      if (template.config.frame) {
        const { type: _type, ...frameConfig } = template.config.frame as any;
        loadedWatermarks.unshift({
          type: 'text' as const,
          content: '__WHITE_FRAME__',
          x: 0,
          y: 0,
          opacity: 1,
          frameConfig,
        });
      }
      setWatermarks(loadedWatermarks);
      setTemplateNameInput(template.name);
      setTemplateDescInput(template.description || '');

      // 加载模板缩略图作为预览图
      if (template.thumbnail) {
        setCurrentImage(template.thumbnail);
        const apiBase = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5001';
        const imgUrl = /^https?:\/\//.test(template.thumbnail) ? template.thumbnail : `${apiBase}${template.thumbnail}`;
        const img = new Image();
        img.onload = () => {
          setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.src = imgUrl;
      }
    }).catch((err) => {
      console.error('加载模板失败:', err);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 计算是否有边框，以及垂直滑块的动态范围
  const activeFrame = watermarks.find(w => w.content === '__WHITE_FRAME__' && w.frameConfig);
  const yMin = activeFrame ? -Math.round(activeFrame.frameConfig!.topWidth) : 0;
  const yMax = activeFrame ? 100 + Math.round(activeFrame.frameConfig!.bottomWidth) : 100;

  // 从图片提取主色调
  const extractDominantColor = (imageUrl: string, top: number, left: number, width: number, height: number): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('rgb(255, 255, 255)');
          return;
        }

        // 设置canvas尺寸为采样区域
        canvas.width = 50;
        canvas.height = 50;

        // 绘制图片的指定区域到canvas
        ctx.drawImage(img, left, top, width, height, 0, 0, 50, 50);

        // 获取像素数据
        let imageData;
        try {
          imageData = ctx.getImageData(0, 0, 50, 50);
        } catch (e) {
          console.warn('Canvas tainted or error reading image data:', e);
          resolve('rgb(255, 255, 255)');
          return;
        }
        const data = imageData.data;

        // 计算平均颜色
        let r = 0, g = 0, b = 0;
        let validPixels = 0;

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 0) { // 忽略完全透明的像素
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            validPixels++;
          }
        }

        if (validPixels === 0) {
          resolve('rgb(255, 255, 255)');
          return;
        }

        r = Math.round(r / validPixels);
        g = Math.round(g / validPixels);
        b = Math.round(b / validPixels);

        resolve(`rgb(${r}, ${g}, ${b})`);
      };
      img.onerror = () => resolve('rgb(255, 255, 255)');
      img.src = imageUrl;
    });
  };

  // 自动提取图片渐变颜色
  const extractGradientColors = async () => {
    if (!currentImage) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      
      if (width === 0 || height === 0) return;

      // 提取上半部分颜色（顶部1/4）
      const topColor = await extractDominantColor(currentImage, 0, 0, width, Math.floor(height / 4) || 1);
      
      // 提取下半部分颜色（底部1/4）
      const bottomColor = await extractDominantColor(currentImage, Math.floor(height * 3 / 4), 0, width, Math.floor(height / 4) || 1);

      console.log('🎨 自动提取渐变颜色:', { start: topColor, end: bottomColor });
      setAutoGradientColors({ start: topColor, end: bottomColor });
    };
    img.src = currentImage;
  };

  // 当图片加载或切换到渐变模式时提取颜色
  useEffect(() => {
    if (currentImage && frameColorType === 'gradient' && watermarkCategory === 'frame') {
      // 当颜色是默认值时才自动提取
      if (frameGradientStart === '#ffffff' || frameGradientEnd === '#f0f0f0') {
        extractGradientColors();
      }
    }
  }, [currentImage, frameColorType, watermarkCategory, frameGradientStart, frameGradientEnd]);

  // 当上传新图片时，重新加载EXIF数据
  useEffect(() => {
    const loadExifData = async () => {
      if (currentImage) {
        console.log('📸 开始加载EXIF数据:', currentImage);
        setExifDataLoaded(false);
        setExifLoading(true);
        try {
          const data = await imageApi.getExifData(currentImage);
          console.log('✓ EXIF数据加载成功:', data);
          // 合并：有实际EXIF值的用实际值，没有的用默认值
          const mergedFields: Record<string, string | null> = {};
          ALL_EXIF_FIELDS.forEach(f => {
            const realVal = data.fields[f];
            mergedFields[f] = (realVal !== null && realVal !== undefined && realVal !== '') ? realVal : DEFAULT_EXIF_VALUES[f];
          });
          setExifFields(mergedFields as any);
          // labels 用后端返回的中文名
          setExifLabels(data.labels);
          setExifDataLoaded(true);
        } catch (error) {
          console.error('❌ 加载EXIF数据失败:', error);
          // 失败时使用全默认值
          setExifFields(Object.fromEntries(ALL_EXIF_FIELDS.map(f => [f, DEFAULT_EXIF_VALUES[f]])) as any);
          setExifDataLoaded(true);
        } finally {
          setExifLoading(false);
        }
      } else {
        setExifDataLoaded(false);
        setExifLoading(false);
        setSelectedExifFields([]);
      }
    };
    loadExifData();
  }, [currentImage]);

  // 当选中水印时，加载其属性到编辑器
  useEffect(() => {
    if (selectedWatermarkIndex !== null && watermarks[selectedWatermarkIndex]) {
      const w = watermarks[selectedWatermarkIndex];
      
      // 边框水印
      if (w.content === '__WHITE_FRAME__' && w.frameConfig) {
        setWatermarkCategory('frame');
        const fc = w.frameConfig;
        setFrameColorType(fc.colorType);
        if (fc.solidColor) setFrameSolidColor(fc.solidColor);
        if (fc.gradientStart) setFrameGradientStart(fc.gradientStart);
        if (fc.gradientEnd) setFrameGradientEnd(fc.gradientEnd);
        if (fc.gradientDirection) setFrameGradientDirection(fc.gradientDirection);
        if (fc.blurAmount !== undefined) setFrameBlurAmount(fc.blurAmount);
        setFrameTopWidth(fc.topWidth);
        setFrameBottomWidth(fc.bottomWidth);
        setFrameSideWidth(fc.sideWidth);
        setFrameBorderRadius(fc.borderRadius);
        setFrameShadow(fc.shadow);
        if (fc.shadowBlur !== undefined) setFrameShadowBlur(fc.shadowBlur);
        if (fc.shadowColor) setFrameShadowColor(fc.shadowColor);
        return;
      }
      
      if (w.type === 'text' && w.content !== '__WHITE_FRAME__') {
        if (w.subType === 'custom') {
          setWatermarkCategory('text');
          setTextWatermarkType('custom');
          setTextInput(w.content || '');
          setFontSize(w.fontSize || 24);
          setTextColor(w.color || '#ffffff');
          setOpacity(w.opacity);
          if (w.fontFamily) {
            const font = fonts.find(f => f.name === w.fontFamily);
            if (font) {
              setSelectedFont(font);
            } else {
              // 查找变体字体
              for (const f of fonts) {
                const variant = f.files?.find(v => v.name === w.fontFamily);
                if (variant) { setSelectedFont({ ...f, name: variant.name, path: variant.path }); break; }
              }
            }
          }
        } else if (w.subType === 'exif' && w.exifConfig) {
          setWatermarkCategory('text');
          setTextWatermarkType('exif');
          setSelectedExifFields(w.exifConfig.fields);
          setExifSeparator(w.exifConfig.separator);
          setFontSize(w.fontSize || 24);
          setTextColor(w.color || '#ffffff');
          setOpacity(w.opacity);
          if (w.fontFamily) {
            const font = fonts.find(f => f.name === w.fontFamily);
            if (font) {
              setSelectedFont(font);
            } else {
              for (const f of fonts) {
                const variant = f.files?.find(v => v.name === w.fontFamily);
                if (variant) { setSelectedFont({ ...f, name: variant.name, path: variant.path }); break; }
              }
            }
          }
        }
      }
      
      // 图片水印
      if (w.type === 'image') {
        if (!w.imageUrl) {
          return;
        }

        setWatermarkCategory('image');
        setPreviewImageWatermark({
          imageUrl: w.imageUrl,
          x: w.x,
          y: w.y,
          width: w.width || 20,
          height: w.height || 20,
        });
        setOpacity(w.opacity);
      }
    }
  }, [selectedWatermarkIndex]);

  // 实时更新选中水印的属性
  useEffect(() => {
    if (selectedWatermarkIndex !== null && watermarks[selectedWatermarkIndex]) {
      const w = watermarks[selectedWatermarkIndex];
      
      // 边框水印
      if (w.content === '__WHITE_FRAME__') {
        updateWatermark(selectedWatermarkIndex, {
          frameConfig: {
            colorType: frameColorType,
            solidColor: frameSolidColor,
            gradientStart: frameGradientStart,
            gradientEnd: frameGradientEnd,
            gradientDirection: frameGradientDirection,
            blurAmount: frameBlurAmount,
            topWidth: frameTopWidth,
            bottomWidth: frameBottomWidth,
            sideWidth: frameSideWidth,
            borderRadius: frameBorderRadius,
            shadow: frameShadow,
            shadowBlur: frameShadowBlur,
            shadowColor: frameShadowColor,
          } as any,
        });
        return;
      }
      
      if (w.type === 'text' && w.content !== '__WHITE_FRAME__') {
        if (w.subType === 'custom') {
          updateWatermark(selectedWatermarkIndex, {
            content: textInput,
            fontSize,
            color: textColor,
            opacity,
            fontFamily: selectedFont?.name || 'Arial',
            fontPath: selectedFont?.path,
          });
        } else if (w.subType === 'exif') {
          updateWatermark(selectedWatermarkIndex, {
            exifConfig: {
              fields: selectedExifFields,
              separator: exifSeparator,
            },
            fontSize,
            color: textColor,
            opacity,
            fontFamily: selectedFont?.name || 'Arial',
            fontPath: selectedFont?.path,
          });
        }
      }
      
      // 图片水印实时更新
      if (w.type === 'image' && previewImageWatermark) {
        updateWatermark(selectedWatermarkIndex, {
          imageUrl: previewImageWatermark.imageUrl,
          x: previewImageWatermark.x,
          y: previewImageWatermark.y,
          width: previewImageWatermark.width,
          height: previewImageWatermark.height,
          opacity,
        });
      }
    }
  }, [
    textInput, fontSize, textColor, opacity, selectedFont, 
    selectedExifFields, exifSeparator,
    previewImageWatermark,
    frameColorType, frameSolidColor, frameGradientStart, frameGradientEnd,
    frameGradientDirection, frameBlurAmount, frameTopWidth, frameBottomWidth,
    frameSideWidth, frameBorderRadius, frameShadow, frameShadowBlur, frameShadowColor
  ]);

  // 实时预览边框效果 - 自动创建或更新边框水印
  useEffect(() => {
    if (!currentImage || watermarkCategory !== 'frame') return;

    // 判断是否使用自动提取（使用默认颜色值）
    const useAutoExtract = frameColorType === 'gradient' && 
      (frameGradientStart === '#ffffff' || frameGradientStart === '' || !frameGradientStart) &&
      (frameGradientEnd === '#f0f0f0' || frameGradientEnd === '' || !frameGradientEnd);

    const frameConfig = {
      colorType: frameColorType,
      solidColor: frameSolidColor,
      gradientStart: useAutoExtract ? undefined : frameGradientStart,
      gradientEnd: useAutoExtract ? undefined : frameGradientEnd,
      gradientAutoExtract: useAutoExtract, // 标记是否自动提取
      gradientDirection: frameGradientDirection,
      blurAmount: frameBlurAmount,
      topWidth: frameTopWidth,
      bottomWidth: frameBottomWidth,
      sideWidth: frameSideWidth,
      borderRadius: frameBorderRadius,
      shadow: frameShadow,
      shadowBlur: frameShadowBlur,
      shadowColor: frameShadowColor,
    } as any;

    const existingFrameIndex = watermarks.findIndex(w => w.content === '__WHITE_FRAME__');
    
    if (existingFrameIndex !== -1) {
      // 更新现有边框
      updateWatermark(existingFrameIndex, { frameConfig });
    } else {
      // 自动添加新边框进行预览
      addWatermark({
        type: 'text',
        content: '__WHITE_FRAME__',
        x: 0,
        y: 0,
        opacity: 1,
        frameConfig,
      });
    }
  }, [
    watermarkCategory,
    frameColorType, frameSolidColor, frameGradientStart, frameGradientEnd,
    frameGradientDirection, frameBlurAmount, frameTopWidth, frameBottomWidth,
    frameSideWidth, frameBorderRadius, frameShadow, frameShadowBlur, frameShadowColor,
    currentImage
  ]);

  // 加载字体列表
  useEffect(() => {
    const loadFonts = async () => {
      try {
        const fontList = await fontApi.getFonts();
        setFonts(fontList);
        if (fontList.length > 0) {
          setSelectedFont(fontList[0]);
        }
        // 预加载所有字体（主字体 + 变体）
        const encodeFontUrl = (p: string) => p.split('/').map(s => encodeURIComponent(s)).join('/');
        fontList.forEach(font => {
          // 加载主字体
          if (!loadedFonts.has(font.name)) {
            const fontFace = new FontFace(font.name, `url(${encodeFontUrl(font.path)})`);
            fontFace.load().then((loadedFace) => {
              document.fonts.add(loadedFace);
              setLoadedFonts(prev => new Set(prev).add(font.name));
            }).catch((error) => {
              console.error(`预加载字体 ${font.name} 失败:`, error);
            });
          }
          // 加载变体字体
          font.files?.forEach(file => {
            if (!loadedFonts.has(file.name)) {
              const variantFace = new FontFace(file.name, `url(${encodeFontUrl(file.path)})`);
              variantFace.load().then((loadedFace) => {
                document.fonts.add(loadedFace);
                setLoadedFonts(prev => new Set(prev).add(file.name));
              }).catch(() => {});
            }
          });
        });
      } catch (error) {
        console.error('加载字体失败:', error);
      }
    };
    loadFonts();
  }, []);

  // 加载水印库
  useEffect(() => {
    const loadWatermarks = async () => {
      try {
        const [logoData, sigData] = await Promise.all([
          watermarkApi.getWatermarks('logo'),
          watermarkApi.getWatermarks('signature'),
        ]);
        setLogoWatermarks(logoData.watermarks);
        setSignatureWatermarks(sigData.watermarks);
      } catch (error) {
        console.error('加载水印库失败:', error);
      }
    };
    loadWatermarks();
  }, []);

  // 动态加载字体
  const encodeFontUrl = (p: string) => p.split('/').map(s => encodeURIComponent(s)).join('/');
  const loadFont = (font: Font | { name: string; path: string }) => {
    if (loadedFonts.has(font.name)) return;

    const fontFace = new FontFace(font.name, `url(${encodeFontUrl(font.path)})`);
    fontFace.load().then((loadedFace) => {
      document.fonts.add(loadedFace);
      setLoadedFonts(prev => new Set(prev).add(font.name));
    }).catch((error) => {
      console.error(`加载字体 ${font.name} 失败:`, error);
    });
  };

  // 当选择字体时加载字体
  useEffect(() => {
    if (selectedFont) {
      loadFont(selectedFont);
    }
  }, [selectedFont]);

  // 监听图片显示尺寸变化
  useEffect(() => {
    const updateDisplaySize = () => {
      if (imageRef.current) {
        setDisplaySize({
          width: imageRef.current.offsetWidth,
          height: imageRef.current.offsetHeight
        });
      }
    };

    if (currentImage) {
      // 等待图片加载后再获取尺寸
      const timer = setTimeout(updateDisplaySize, 100);
      window.addEventListener('resize', updateDisplaySize);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', updateDisplaySize);
      };
    }
  }, [currentImage, watermarks]);

  // 处理图片上传
  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('请上传图片文件');
      return;
    }

    setUploading(true);
    try {
      const url = await imageApi.uploadImage(file);
      setCurrentImage(url);
      
      // 获取图片尺寸
      const img = new Image();
      img.onload = () => {
        setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.src = `http://localhost:5001${url}`;
    } catch (error) {
      console.error('上传失败:', error);
      alert('图片上传失败');
    } finally {
      setUploading(false);
    }
  };

  // 文件选择
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageUpload(file);
    }
  };

  // 拖拽上传
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      handleImageUpload(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  // 添加自定义文字水印
  const handleAddCustomTextWatermark = () => {
    if (!textInput.trim()) {
      alert('请输入水印文字');
      return;
    }

    addWatermark({
      type: 'text',
      subType: 'custom',
      content: textInput,
      x: 50,
      y: 90,
      fontSize,
      color: textColor,
      opacity,
      fontFamily: selectedFont?.name || 'Arial',
      fontPath: selectedFont?.path,
    });

    setTextInput('');
    setSelectedWatermarkIndex(null);
  };

  // 添加EXIF水印
  const handleAddExifWatermark = () => {
    if (selectedExifFields.length === 0) {
      alert('请至少选择一个EXIF字段');
      return;
    }

    addWatermark({
      type: 'text',
      subType: 'exif',
      exifConfig: {
        fields: selectedExifFields,
        separator: exifSeparator,
      },
      x: 50,
      y: 90,
      fontSize,
      color: textColor,
      opacity,
      fontFamily: selectedFont?.name || 'Arial',
      fontPath: selectedFont?.path,
    });

    setSelectedWatermarkIndex(null);
  };

  // 确认编辑（关闭编辑模式）
  const handleConfirmEdit = () => {
    setSelectedWatermarkIndex(null);
    setPreviewImageWatermark(null);
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setSelectedWatermarkIndex(null);
    setPreviewImageWatermark(null);
    setTextInput('');
    setSelectedExifFields([]);
    setFontSize(24);
    setTextColor('#ffffff');
    setOpacity(0.8);
  };

  // 更新水印位置
  const handleUpdatePosition = (index: number, x: number, y: number) => {
    updateWatermark(index, { x, y });
  };

  // 添加图片水印 - 预览模式
  const handleWatermarkImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      // 上传到对应分类的水印库
      await watermarkApi.uploadWatermark(file, imageWatermarkTab);
      
      // 刷新对应分类的水印库
      const data = await watermarkApi.getWatermarks(imageWatermarkTab);
      if (imageWatermarkTab === 'logo') {
        setLogoWatermarks(data.watermarks);
      } else {
        setSignatureWatermarks(data.watermarks);
      }
    } catch (error) {
      console.error('水印上传失败:', error);
      alert('水印图片上传失败');
    } finally {
      setUploading(false);
    }
  };

  // 从水印库选择
  const handleSelectFromLibrary = (watermarkUrl: string) => {
    setPreviewImageWatermark({
      imageUrl: watermarkUrl,
      x: 50,
      y: 50,
      width: 20,
      height: 20,
    });
  };

  // 删除水印库中的图片
  const handleDeleteWatermark = async (filename: string, category: 'logo' | 'signature') => {
    if (!confirm('确定要删除这个水印图片吗？')) return;
    
    try {
      await watermarkApi.deleteWatermark(filename, category);
      // 刷新对应分类列表
      const data = await watermarkApi.getWatermarks(category);
      if (category === 'logo') {
        setLogoWatermarks(data.watermarks);
      } else {
        setSignatureWatermarks(data.watermarks);
      }
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    }
  };

  // 确认添加图片水印
  const handleConfirmImageWatermark = () => {
    if (!previewImageWatermark) return;
    
    addWatermark({
      type: 'image',
      imageUrl: previewImageWatermark.imageUrl,
      x: previewImageWatermark.x,
      y: previewImageWatermark.y,
      width: previewImageWatermark.width,
      height: previewImageWatermark.height,
      opacity,
    });
    
    setPreviewImageWatermark(null);
  };

  // 取消图片水印预览
  const handleCancelImageWatermark = () => {
    setPreviewImageWatermark(null);
  };

  // 处理并下载
  // 选择导出目录
  const handleSelectExportDir = async () => {
    try {
      // @ts-ignore - File System Access API
      const handle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'downloads',
      });
      setExportDirHandle(handle);
      setExportDirName(handle.name);
      localStorage.setItem('exportDirName', handle.name);
    } catch (error: any) {
      if (error.name === 'AbortError') return;
      console.error('选择文件夹失败:', error);
      alert('您的浏览器不支持文件夹选择功能，请使用 Chrome 或 Edge 浏览器。');
    }
  };

  const handleProcess = async () => {
    if (!currentImage) {
      alert('请先上传图片');
      return;
    }

    // 如果还没选过导出目录，先选择
    let dirHandle = exportDirHandle;
    if (!dirHandle) {
      try {
        // @ts-ignore - File System Access API
        dirHandle = await window.showDirectoryPicker({
          mode: 'readwrite',
          startIn: 'downloads',
        });
        setExportDirHandle(dirHandle);
        setExportDirName((dirHandle as any).name);
        localStorage.setItem('exportDirName', (dirHandle as any).name);
      } catch (error: any) {
        if (error.name === 'AbortError') return;
        console.error('选择文件夹失败:', error);
        alert('请先选择导出目录');
        return;
      }
    }

    setProcessing(true);
    try {
      // 查找边框水印
      const frameWatermark = watermarks.find(w => w.content === '__WHITE_FRAME__');
      
      const config = {
        watermarks: watermarks.filter(w => w.content !== '__WHITE_FRAME__'),
        frame: frameWatermark?.frameConfig || null,
      };

      const resultUrl = await imageApi.processImage(currentImage, config);
      
      // 获取文件 blob
      const response = await fetch(resultUrl);
      const blob = await response.blob();
      
      // 生成文件名：原始文件名 + _watermarked
      const originalName = currentImage.split('/').pop()?.replace(/\.[^.]+$/, '') || 'image';
      const fileName = `${originalName}_watermarked.jpg`;
      
      // 写入选定目录
      try {
        // @ts-ignore
        const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
        // @ts-ignore
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        alert(`已保存到 ${(dirHandle as any).name}/${fileName}`);
      } catch (writeError: any) {
        // 权限过期需重新选择
        if (writeError.name === 'NotAllowedError') {
          setExportDirHandle(null);
          alert('目录访问权限已过期，请重新选择导出目录');
        } else {
          throw writeError;
        }
      }
    } catch (error) {
      console.error('处理失败:', error);
      alert('图片处理失败');
    } finally {
      setProcessing(false);
    }
  };

  // 保存为模板
  const handleSaveTemplate = async () => {
    if (!templateNameInput.trim()) {
      alert('请输入模板名称');
      return;
    }

    try {
      const frameWatermark = watermarks.find(w => w.content === '__WHITE_FRAME__');

      // 构建 FormData 上传图片
      const formData = new FormData();
      formData.append('name', templateNameInput.trim());
      formData.append('description', templateDescInput);
      formData.append('isPublic', String(templateIsPublic));
      formData.append('config', JSON.stringify({
        watermarks: watermarks.filter(w => w.content !== '__WHITE_FRAME__'),
        frame: frameWatermark?.frameConfig ? {
          type: 'frame',
          ...frameWatermark.frameConfig,
        } as any : undefined,
      }));

      // 如果有当前图片，上传原图用于生成预览
      if (currentImage) {
        const response = await fetch(currentImage);
        const blob = await response.blob();
        const file = new File([blob], 'template_image.jpg', { type: blob.type || 'image/jpeg' });
        formData.append('imageFile', file);
      }

      await templateApi.createTemplateWithImage(formData);

      alert('模板保存成功！');
      setShowSaveModal(false);
    } catch (error) {
      console.error('保存失败:', error);
      alert('模板保存失败');
    }
  };

  // 渲染水印显示名称
  const getWatermarkDisplayName = (w: any) => {
    if (w.content === '__WHITE_FRAME__') return '🖼️ 相框水印';
    if (w.type === 'text') {
      if (w.subType === 'exif') return `📷 EXIF水印`;
      return `💬 文本水印`;
    }
    return `🖼️ 图片水印`;
  };

  return (
    <div className="min-h-screen bg-[#000]">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-sm border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <a href="/">
              <img src={`${API_BASE}/uploads/hero/logo.svg`} alt="LOGO" className="w-8 h-8" />
            </a>
            <Link to="/" className="text-white/60 hover:text-white text-sm transition-colors">
              返回主页
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Title + Action Buttons */}
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold text-white tracking-tight">图片编辑器</h1>
          <div className="flex items-center gap-3">
            <button
              onClick={() => isAuthenticated ? setShowSaveModal(true) : toast('请先登录后再保存模板', 'info')}
              className={`flex items-center px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
                isAuthenticated
                  ? 'text-white bg-white/10 border-white/20 hover:bg-white/15'
                  : 'text-white/40 bg-white/5 border-white/10 cursor-not-allowed'
              }`}
            >
              <Save className="w-4 h-4 mr-2" />
              保存为模板
            </button>
            <button className="flex items-center px-4 py-2 text-sm font-medium text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/15 transition-colors">
              <Download className="w-4 h-4 mr-2" />
              下载图片
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Sidebar - Tools */}
          <div className="lg:col-span-1">
            <div className="bg-white/5 border border-white/10 rounded-xl p-4 sticky top-4 max-h-[calc(100vh-100px)] overflow-y-auto">
              <h3 className="font-semibold text-white mb-4">
                {selectedWatermarkIndex !== null ? '✏️ 编辑水印' : '🛠️ 添加水印'}
              </h3>

              {/* Upload Image */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-white/60 mb-2">
                  上传图片
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/15 disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  {uploading ? '上传中...' : '选择图片'}
                </button>
              </div>

              {/* 水印类别选择 */}
              {selectedWatermarkIndex === null && (
                <div className="mb-4 border-t border-white/10 pt-4">
                  <label className="block text-sm font-medium text-white/60 mb-2">
                    水印类型
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => setWatermarkCategory('text')}
                      className={`flex flex-col items-center justify-center p-3 rounded border-2 transition-all text-white ${
                        watermarkCategory === 'text'
                          ? 'border-white/40 bg-white/10'
                          : 'border-white/10 hover:border-white/20'
                      }`}
                    >
                      <Type className="w-5 h-5 mb-1" />
                      <span className="text-xs">文字</span>
                    </button>
                    <button
                      onClick={() => setWatermarkCategory('image')}
                      className={`flex flex-col items-center justify-center p-3 rounded border-2 transition-all text-white ${
                        watermarkCategory === 'image'
                          ? 'border-white/40 bg-white/10'
                          : 'border-white/10 hover:border-white/20'
                      }`}
                    >
                      <ImageIcon className="w-5 h-5 mb-1" />
                      <span className="text-xs">图片</span>
                    </button>
                    <button
                      onClick={() => setWatermarkCategory('frame')}
                      className={`flex flex-col items-center justify-center p-3 rounded border-2 transition-all text-white ${
                        watermarkCategory === 'frame'
                          ? 'border-white/40 bg-white/10'
                          : 'border-white/10 hover:border-white/20'
                      }`}
                    >
                      <Frame className="w-5 h-5 mb-1" />
                      <span className="text-xs">边框</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 文字水印 */}
              {watermarkCategory === 'text' && (
                <div className="border-t border-white/10 pt-4">
                  <h4 className="text-sm font-medium text-white mb-3">文字水印</h4>

                  {/* 文字水印子类型选择 */}
                  {selectedWatermarkIndex === null && (
                    <div className="mb-3">
                      <div className="flex gap-2">
                        <button
                          onClick={() => setTextWatermarkType('custom')}
                          className={`flex-1 px-3 py-2 text-xs rounded border transition-all text-white ${
                            textWatermarkType === 'custom'
                              ? 'border-white/40 bg-white/10 font-medium'
                              : 'border-white/10 hover:border-white/20'
                          }`}
                        >
                          自定义文本
                        </button>
                        <button
                          onClick={() => setTextWatermarkType('exif')}
                          disabled={!currentImage || exifLoading}
                          className={`flex-1 px-3 py-2 text-xs rounded border transition-all text-white ${
                            textWatermarkType === 'exif'
                              ? 'border-white/40 bg-white/10 font-medium'
                              : 'border-white/10 hover:border-white/20 disabled:opacity-50 disabled:cursor-not-allowed'
                          }`}
                        >
                          {exifLoading ? '加载中...' : '照片信息'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 自定义文本水印输入 */}
                  {textWatermarkType === 'custom' && (
                    <>
                      <input
                        type="text"
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder="输入水印文字"
                        className="w-full px-3 py-2 border border-white/10 bg-transparent rounded text-white placeholder:text-white/30 mb-2 text-sm focus:outline-none focus:ring-1 focus:ring-white/30"
                      />
                    </>
                  )}

                  {/* EXIF水印选择器 */}
                  {textWatermarkType === 'exif' && (
                    <div className="mb-2">
                      {exifDataLoaded ? (
                        <ExifSelector
                          availableFields={exifFields}
                          fieldLabels={exifLabels}
                          selectedFields={selectedExifFields}
                          separator={exifSeparator}
                          onFieldsChange={setSelectedExifFields}
                          onSeparatorChange={setExifSeparator}
                        />
                      ) : (
                        <div className="text-xs text-white/40 p-3 bg-white/5 rounded">
                          {currentImage ? '正在加载照片信息...' : '请先上传图片'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 通用文字样式设置 */}
                  <div className="space-y-2 mb-2">
                    <div className="relative">
                      <label className="text-xs text-white/50 block mb-1">字体选择</label>
                      {/* 第一层：字体家族选择 */}
                      <div
                        onClick={() => setShowFontDropdown(!showFontDropdown)}
                        className="w-full px-3 py-2 border border-white/10 bg-transparent rounded text-sm text-white cursor-pointer hover:border-white/20 flex items-center justify-between"
                      >
                        <span style={{ fontFamily: selectedFont?.name || 'inherit' }}>
                          {selectedFont ? `${selectedFont.name} - AaBb水印` : '选择字体'}
                        </span>
                        <span className="text-white/40 text-xs">{showFontDropdown ? '▲' : '▼'}</span>
                      </div>
                      {showFontDropdown && (
                        <div className="absolute z-50 w-full mt-1 bg-[#111] border border-white/10 rounded max-h-64 overflow-y-auto">
                          {fonts.length === 0 && (
                            <div className="px-3 py-2 text-xs text-white/30">暂无字体（请添加字体文件）</div>
                          )}
                          {fonts.map((font) => (
                            <div
                              key={font.name}
                              onClick={() => {
                                setSelectedFont(font);
                                setSelectedFontFamily(font);
                                setSelectedFontVariant(null);
                                setShowFontDropdown(false);
                              }}
                              className={`px-3 py-2 cursor-pointer hover:bg-white/5 transition-colors border-b border-white/10 last:border-b-0 text-white ${
                                selectedFontFamily?.name === font.name ? 'bg-white/10' : ''
                              }`}
                            >
                              <div className="text-xs text-white/30 mb-0.5">{font.name}</div>
                              <div style={{ fontFamily: font.name, fontSize: '16px' }}>AaBbCc 水印预览 123</div>
                              {font.files && font.files.length > 1 && (
                                <div className="text-xs text-white/30 mt-0.5">{font.files.length} 个变体可选</div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {/* 第二层：变体选择（选中字体有多变体时显示） */}
                      {selectedFontFamily && selectedFontFamily.files && selectedFontFamily.files.length > 1 && (
                        <div className="mt-1 border border-white/10 rounded bg-white/5 max-h-32 overflow-y-auto">
                          <div className="px-2 py-1 text-xs text-white/30 border-b border-white/10 sticky top-0 bg-white/5">
                            {selectedFontFamily.name} 的字体变体：
                          </div>
                          {selectedFontFamily.files.map((file) => (
                            <div
                              key={file.path}
                              onClick={() => {
                                setSelectedFontVariant(file.path);
                                setSelectedFont({ ...selectedFontFamily, name: file.name, path: file.path });
                              }}
                              className={`px-2 py-1.5 cursor-pointer hover:bg-white/5 transition-colors text-sm flex items-center justify-between text-white ${
                                selectedFontVariant === file.path ? 'bg-white/10' : ''
                              }`}
                            >
                              <span style={{ fontFamily: file.name, fontSize: '14px' }}>{file.name} - AaBb水印</span>
                              {selectedFontVariant === file.path && <span className="text-xs">✓</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="text-xs text-white/50">大小: {fontSize}%</label>
                      <input type="range" min="0.5" max="15" step="0.5" value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" />
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1">
                        <label className="text-xs text-white/50">颜色:</label>
                        <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-6 w-10 bg-transparent rounded" />
                      </div>
                      <div className="flex items-center gap-1 flex-1">
                        <label className="text-xs text-white/50 whitespace-nowrap">透明: {Math.round(opacity * 100)}%</label>
                        <input type="range" min="0" max="1" step="0.1" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" />
                      </div>
                    </div>
                  </div>

                  {/* 添加/编辑按钮 */}
                  <div className="flex space-x-2">
                    {selectedWatermarkIndex === null ? (
                      <button
                        onClick={textWatermarkType === 'custom' ? handleAddCustomTextWatermark : handleAddExifWatermark}
                        disabled={
                          textWatermarkType === 'custom'
                            ? !textInput.trim()
                            : selectedExifFields.length === 0
                        }
                        className="flex-1 px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 disabled:bg-gray-600"
                      >
                        <Type className="w-4 h-4 inline mr-2" />
                        添加水印
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={handleConfirmEdit}
                          className="flex-1 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded hover:bg-emerald-700"
                        >
                          ✓ 完成
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          className="flex-1 px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded hover:bg-white/15"
                        >
                          ✕ 取消
                        </button>
                      </>
                    )}
                  </div>

                  {selectedWatermarkIndex !== null && (
                    <div className="mt-2 p-2 bg-blue-900/30 border border-blue-400/30 rounded text-xs text-blue-300">
                      💡 实时预览：修改会立即显示在右侧画布
                    </div>
                  )}
                </div>
              )}

              {/* 图片水印 */}
              {watermarkCategory === 'image' && (
                <div className="border-t border-white/10 pt-4">
                  <h4 className="text-sm font-medium text-white mb-3">图片水印</h4>

                  {!previewImageWatermark ? (
                    <>
                      {/* 分类标签页 */}
                      <div className="flex mb-3 border border-white/10 rounded overflow-hidden">
                        <button
                          onClick={() => setImageWatermarkTab('logo')}
                          className={`flex-1 px-3 py-1.5 text-xs font-medium transition-colors ${
                            imageWatermarkTab === 'logo'
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/5 text-white/40 hover:bg-white/10'
                          }`}
                        >
                          🏷️ LOGO水印
                        </button>
                        <button
                          onClick={() => setImageWatermarkTab('signature')}
                          className={`flex-1 px-3 py-1.5 text-xs font-medium transition-colors ${
                            imageWatermarkTab === 'signature'
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/5 text-white/40 hover:bg-white/10'
                          }`}
                        >
                          ✍️ 签名水印
                        </button>
                      </div>

                      {/* 上传按钮 */}
                      <div className="space-y-2">
                        <input
                          ref={watermarkInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleWatermarkImageUpload}
                          className="hidden"
                        />
                        <button
                          onClick={() => watermarkInputRef.current?.click()}
                          disabled={uploading}
                          className="w-full px-4 py-2 text-sm font-medium text-white/70 bg-white/5 border border-white/10 rounded hover:bg-white/10 disabled:bg-white/5"
                        >
                          <ImageIcon className="w-4 h-4 inline mr-2" />
                          {uploading ? '上传中...' : imageWatermarkTab === 'logo' ? '上传LOGO' : '上传签名'}
                        </button>
                      </div>

                      {/* 水印库 - 根据当前标签页显示 */}
                      {(() => {
                        const currentWatermarks = imageWatermarkTab === 'logo' ? logoWatermarks : signatureWatermarks;
                        return (
                          <div className="mt-3">
                            <div className="text-xs font-medium text-white/40 mb-2">
                              📚 {imageWatermarkTab === 'logo' ? 'LOGO' : '签名'}水印库 ({currentWatermarks.length})
                            </div>
                            <div className="border border-white/10 rounded p-2 bg-white/5" style={{ maxHeight: currentWatermarks.length > 9 ? '17rem' : 'auto', overflowY: currentWatermarks.length > 9 ? 'auto' : 'visible' }}>
                              {currentWatermarks.length === 0 ? (
                                <div className="text-center text-white/30 text-sm py-4">
                                  还没有{imageWatermarkTab === 'logo' ? 'LOGO' : '签名'}水印
                                </div>
                              ) : (
                                <div className="grid grid-cols-3 gap-2">
                                  {currentWatermarks.map((wm) => (
                                    <div
                                      key={wm.filename}
                                      className="relative border border-white/10 rounded p-1 bg-black hover:bg-white/5 transition-colors cursor-pointer group"
                                    >
                                      <img
                                        src={`http://localhost:5001${wm.url}`}
                                        alt="水印"
                                        className="w-full h-16 object-contain"
                                        style={{ backgroundImage: 'linear-gradient(45deg, #999 25%, transparent 25%), linear-gradient(-45deg, #999 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #999 75%), linear-gradient(-45deg, transparent 75%, #999 75%)', backgroundSize: '8px 8px', backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px' }}
                                        onClick={() => handleSelectFromLibrary(wm.url)}
                                      />
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteWatermark(wm.filename, imageWatermarkTab);
                                        }}
                                        className="absolute top-1 right-1 bg-red-500 text-white text-xs px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <div className="space-y-3">
                      {/* 预览缩略图 */}
                      <div className="border border-white/10 rounded p-2 bg-white/5">
                        <img 
                          src={`http://localhost:5001${previewImageWatermark.imageUrl}`}
                          alt="水印预览"
                          className="w-full h-24 object-contain"
                        />
                      </div>

                      {/* 位置调整 */}
                      <div>
                        <label className="text-xs text-white/50 block mb-1">
                          水平位置: {previewImageWatermark.x}%
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={previewImageWatermark.x}
                          onChange={(e) => setPreviewImageWatermark({
                            ...previewImageWatermark,
                            x: Number(e.target.value)
                          })}
                          className="w-full"
                        />
                      </div>
                      
                      <div>
                        <label className="text-xs text-white/50 block mb-1">
                          垂直位置: {previewImageWatermark.y}%
                        </label>
                        <input
                          type="range"
                          min={yMin}
                          max={yMax}
                          value={previewImageWatermark.y}
                          onChange={(e) => setPreviewImageWatermark({
                            ...previewImageWatermark,
                            y: Number(e.target.value)
                          })}
                          className="w-full"
                        />
                      </div>

                      {/* 尺寸调整 */}
                      <div>
                        <label className="text-xs text-white/50 block mb-1">
                          宽度比例: {previewImageWatermark.width}%
                        </label>
                        <input
                          type="range"
                          min="5"
                          max="50"
                          value={previewImageWatermark.width}
                          onChange={(e) => setPreviewImageWatermark({
                            ...previewImageWatermark,
                            width: Number(e.target.value),
                            height: Number(e.target.value), // 保持宽高一致
                          })}
                          className="w-full"
                        />
                      </div>

                      {/* 透明度 */}
                      <div>
                        <label className="text-xs text-white/50 block mb-1">
                          透明度: {Math.round(opacity * 100)}%
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.1"
                          value={opacity}
                          onChange={(e) => setOpacity(Number(e.target.value))}
                          className="w-full"
                        />
                      </div>

                      {/* 确认/取消按钮 */}
                      <div className="flex space-x-2">
                        {selectedWatermarkIndex !== null ? (
                          <>
                            <button
                              onClick={handleConfirmEdit}
                              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
                            >
                              ✓ 完成编辑
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              className="flex-1 px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded hover:bg-white/15"
                            >
                              ✕ 取消
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={handleConfirmImageWatermark}
                              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-green-600 rounded hover:bg-green-700"
                            >
                              ✓ 确认添加
                            </button>
                            <button
                              onClick={handleCancelImageWatermark}
                              className="flex-1 px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded hover:bg-white/15"
                            >
                              ✕ 取消
                            </button>
                          </>
                        )}
                      </div>

                      <div className="mt-2 p-2 bg-blue-900/30 border border-blue-400/30 rounded text-xs text-blue-300">
                        💡 提示：调整后可在右侧画布实时预览
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 边框水印 */}
              {watermarkCategory === 'frame' && (
                <div className="border-t border-white/10 pt-4 space-y-4">
                  <h4 className="text-sm font-medium text-white mb-3">边框设置</h4>

                  {/* 颜色类型选择 - 默认收起 */}
                  <details className="group">
                  <summary className="text-xs font-medium text-white/60 mb-2 cursor-pointer select-none list-none flex items-center gap-1"><span className="transition-transform group-open:rotate-90">▶</span> 边框类型（当前：{frameColorType === 'white' ? '白色' : frameColorType === 'black' ? '黑色' : frameColorType === 'solid' ? '纯色' : frameColorType === 'gradient' ? '渐变' : '模糊'}）</summary>
                  <div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: 'white', label: '⬜ 白色', color: '#fff' },
                        { value: 'black', label: '⬛ 黑色', color: '#000' },
                        { value: 'solid', label: '🎨 纯色', color: frameSolidColor },
                        { value: 'gradient', label: '🌈 渐变', color: 'linear' },
                        { value: 'blur', label: '💫 模糊', color: 'blur' },
                      ].map((type) => (
                        <button
                          key={type.value}
                          onClick={() => setFrameColorType(type.value as any)}
                          className={`px-3 py-2 text-xs rounded border-2 transition-all text-white ${
                            frameColorType === type.value
                              ? 'border-white/40 bg-white/10 font-medium'
                              : 'border-white/10 bg-white/5 hover:border-white/20'
                          }`}
                        >
                          {type.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  </details>

                  {/* 纯色选择器 */}
                  {frameColorType === 'solid' && (
                    <div>
                      <label className="text-xs text-white/50 block mb-1">选择颜色</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={frameSolidColor}
                          onChange={(e) => setFrameSolidColor(e.target.value)}
                          className="h-10 w-20 bg-transparent rounded cursor-pointer"
                        />
                        <span className="text-sm text-white/50">{frameSolidColor}</span>
                      </div>
                    </div>
                  )}

                  {/* 渐变设置 */}
                  {frameColorType === 'gradient' && (
                    <div className="space-y-2">
                      <div className="p-2 bg-blue-900/30 border border-blue-400/30 rounded text-xs text-blue-300 mb-3">
                        💡 <strong>智能模式</strong>：点击"自动"将在每次处理时从图片提取颜色<br/>
                        <span className="text-blue-300">• 当前图片仅用于预览效果</span><br/>
                        <span className="text-blue-300">• 保存为模板后，每张图片都会提取自己的颜色</span>
                      </div>
                      
                      {/* 显示自动提取的颜色预览 */}
                      {autoGradientColors && (frameGradientStart === '#ffffff' || frameGradientEnd === '#f0f0f0') && (
                        <div className="p-2 bg-emerald-900/30 border border-emerald-400/30 rounded text-xs mb-2">
                          <div className="font-medium text-emerald-300 mb-1">✓ 当前样片预览颜色：</div>
                          <div className="flex items-center gap-2 text-emerald-300">
                            <div className="flex items-center gap-1">
                              <div
                                className="w-4 h-4 rounded border border-white/10"
                                style={{ backgroundColor: autoGradientColors.start }}
                              />
                              <span className="text-xs">{autoGradientColors.start}</span>
                            </div>
                            <span>→</span>
                            <div className="flex items-center gap-1">
                              <div
                                className="w-4 h-4 rounded border border-white/10"
                                style={{ backgroundColor: autoGradientColors.end }}
                              />
                              <span className="text-xs">{autoGradientColors.end}</span>
                            </div>
                          </div>
                          <div className="text-xs text-emerald-300 mt-1">
                            （其他图片将使用各自提取的颜色）
                          </div>
                        </div>
                      )}
                      
                      <div>
                        <label className="text-xs text-white/50 block mb-1">起始颜色（上）</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={frameGradientStart}
                            onChange={(e) => setFrameGradientStart(e.target.value)}
                            className="h-8 w-16 bg-transparent"
                          />
                          <button
                            onClick={() => setFrameGradientStart('#ffffff')}
                            className="text-xs px-2 py-1 bg-white/10 hover:bg-white/15 rounded text-white"
                          >
                            自动
                          </button>
                          <span className="text-xs text-white/40">{frameGradientStart}</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 block mb-1">结束颜色（下）</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={frameGradientEnd}
                            onChange={(e) => setFrameGradientEnd(e.target.value)}
                            className="h-8 w-16 bg-transparent"
                          />
                          <button
                            onClick={() => setFrameGradientEnd('#f0f0f0')}
                            className="text-xs px-2 py-1 bg-white/10 hover:bg-white/15 rounded text-white"
                          >
                            自动
                          </button>
                          <span className="text-xs text-white/40">{frameGradientEnd}</span>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-white/50 block mb-1">渐变方向</label>
                        <select
                          value={frameGradientDirection}
                          onChange={(e) => setFrameGradientDirection(e.target.value as any)}
                          className="w-full px-2 py-1 border border-white/10 bg-transparent rounded text-sm text-white focus:outline-none"
                        >
                          <option value="vertical">垂直 ↕</option>
                          <option value="horizontal">水平 ↔</option>
                          <option value="diagonal">对角 ↗</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* 模糊程度 */}
                  {frameColorType === 'blur' && (
                    <div>
                      <label className="text-xs text-white/50">模糊程度: {frameBlurAmount}</label>
                      <input
                        type="range"
                        min="5"
                        max="100"
                        value={frameBlurAmount}
                        onChange={(e) => setFrameBlurAmount(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}

                  {/* 边框宽度设置 */}
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <label className="text-xs font-medium text-white block">边框宽度</label>
                    <div>
                      <label className="text-xs text-white/50">上: {frameTopWidth}%</label>
                      <input type="range" min="0" max="100" step="0.5" value={frameTopWidth} onChange={(e) => setFrameTopWidth(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="text-xs text-white/50">下: {frameBottomWidth}%</label>
                      <input type="range" min="0" max="100" step="0.5" value={frameBottomWidth} onChange={(e) => setFrameBottomWidth(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="text-xs text-white/50">左右: {frameSideWidth}%</label>
                      <input type="range" min="0" max="100" step="0.5" value={frameSideWidth} onChange={(e) => setFrameSideWidth(Number(e.target.value))} className="w-full" />
                    </div>
                    <div>
                      <label className="text-xs text-white/50">圆角: {frameBorderRadius}%</label>
                      <input type="range" min="0" max="30" step="0.5" value={frameBorderRadius} onChange={(e) => setFrameBorderRadius(Number(e.target.value))} className="w-full" />
                    </div>
                  </div>

                  {/* 投影设置 - 可折叠 */}
                  <details className="pt-2 border-t border-white/10">
                    <summary className="text-xs font-medium text-white/60 cursor-pointer select-none py-1 hover:text-white/80">
                      投影效果 {frameShadow !== 'none' ? `(${frameShadow})` : '(无)'}
                    </summary>
                    <div className="mt-2">
                      <div className="grid grid-cols-3 gap-1 mb-2">
                        {[
                          { value: 'none', label: '无', icon: '⭕' },
                          { value: 'top-left', label: '左上', icon: '↖️' },
                          { value: 'top-right', label: '右上', icon: '↗️' },
                          { value: 'bottom-left', label: '左下', icon: '↙️' },
                          { value: 'bottom-right', label: '右下', icon: '↘️' },
                          { value: 'all', label: '四周', icon: '⬛' },
                        ].map((shadow) => (
                          <button
                            key={shadow.value}
                            onClick={() => setFrameShadow(shadow.value as any)}
                            className={`px-1 py-1 text-xs rounded border transition-all text-white ${
                              frameShadow === shadow.value
                                ? 'border-white/40 bg-white/10 font-medium'
                                : 'border-white/10 bg-white/5 hover:border-white/20'
                            }`}
                          >
                            {shadow.icon} {shadow.label}
                          </button>
                        ))}
                      </div>
                      {frameShadow !== 'none' && (
                        <div className="space-y-1">
                          <div>
                            <label className="text-xs text-white/50">模糊: {frameShadowBlur}%</label>
                            <input type="range" min="0" max="10" step="0.5" value={frameShadowBlur} onChange={(e) => setFrameShadowBlur(Number(e.target.value))} className="w-full" />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-xs text-white/50">颜色:</label>
                            <input type="color" value={frameShadowColor} onChange={(e) => setFrameShadowColor(e.target.value)} className="h-6 w-10 bg-transparent rounded" />
                          </div>
                        </div>
                      )}
                    </div>
                  </details>

                  {/* 应用提示 */}
                  <div className="bg-emerald-900/30 p-2 rounded border border-emerald-400/30 text-center">
                    <p className="text-xs text-emerald-300">
                      ✓ 边框已实时应用，可在右侧画布预览
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center - Canvas */}
          <div className="lg:col-span-2 space-y-4">
            {/* Canvas Area */}
            <div className="bg-white/5 rounded-xl border border-white/10 p-6">
              <h3 className="font-semibold text-white mb-4">🖼️ 画布预览</h3>
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                className="flex items-center justify-center min-h-[500px] bg-black rounded-xl border-2 border-dashed border-white/10"
              >
                {currentImage ? (
                  <div className="relative max-w-full inline-block">
                    {/* 边框容器 */}
                    {(() => {
                      const frameWatermark = watermarks.find(w => w.content === '__WHITE_FRAME__');
                      if (frameWatermark && frameWatermark.frameConfig && displaySize) {
                        const fc = frameWatermark.frameConfig;
                        
                        // 计算实际边框尺寸（百分比相对于显示尺寸）
                        const topWidthPx = (fc.topWidth / 100) * displaySize.height;
                        const bottomWidthPx = (fc.bottomWidth / 100) * displaySize.height;
                        const sideWidthPx = (fc.sideWidth / 100) * displaySize.width;
                        const borderRadiusPx = (fc.borderRadius / 100) * Math.min(displaySize.width, displaySize.height);
                        const shadowBlurPx = ((fc.shadowBlur || 0) / 100) * displaySize.width;
                        
                        // 生成唯一key用于强制重新渲染
                        const frameKey = `${fc.colorType}-${fc.topWidth}-${fc.bottomWidth}-${fc.sideWidth}-${fc.borderRadius}-${fc.shadow}-${fc.shadowBlur}-${fc.shadowColor}`;
                        
                        // 外层容器样式
                        let containerStyle: React.CSSProperties = {
                          display: 'inline-block',
                        };
                        
                        // 边框容器样式（完整的背景色块作为边框，使用padding来控制边框宽度）
                        let borderStyle: React.CSSProperties = {
                          paddingTop: `${topWidthPx}px`,
                          paddingBottom: `${bottomWidthPx}px`,
                          paddingLeft: `${sideWidthPx}px`,
                          paddingRight: `${sideWidthPx}px`,
                          display: 'block',
                          position: 'relative',
                        };
                        
                        // 根据颜色类型设置边框背景色
                        if (fc.colorType === 'white') {
                          borderStyle.backgroundColor = '#FFFFFF';
                        } else if (fc.colorType === 'black') {
                          borderStyle.backgroundColor = '#000000';
                        } else if (fc.colorType === 'solid') {
                          borderStyle.backgroundColor = fc.solidColor;
                        } else if (fc.colorType === 'gradient') {
                          // 渐变边框：预览直接使用用户设置的颜色值（自动提取仅在导出时由后端处理）
                          const startColor = frameGradientStart || '#ffffff';
                          const endColor = frameGradientEnd || '#f0f0f0';
                          
                          const direction = fc.gradientDirection || 'vertical';
                          let gradientDirection = 'to bottom';
                          if (direction === 'horizontal') gradientDirection = 'to right';
                          else if (direction === 'diagonal') gradientDirection = 'to bottom right';
                          
                          borderStyle.backgroundImage = `linear-gradient(${gradientDirection}, ${startColor}, ${endColor})`;
                        } else if (fc.colorType === 'blur') {
                          // 模糊边框：overflow 由独立的模糊容器处理，不设在 borderStyle 上
                        }
                        
                        // 图片容器样式（圆角和投影应用在这里，产生悬浮效果）
                        let imageContainerStyle: React.CSSProperties = {
                          borderRadius: `${borderRadiusPx}px`,
                          overflow: 'hidden',
                          display: 'block',
                          lineHeight: 0,
                          position: 'relative',
                          zIndex: 1,
                        };
                        
                        // 添加投影到图片容器，产生悬浮在边框上的效果
                        if (fc.shadow !== 'none') {
                          let shadowX = 0, shadowY = 0;
                          switch (fc.shadow) {
                            case 'top-left':
                              shadowX = -shadowBlurPx;
                              shadowY = -shadowBlurPx;
                              break;
                            case 'top-right':
                              shadowX = shadowBlurPx;
                              shadowY = -shadowBlurPx;
                              break;
                            case 'bottom-left':
                              shadowX = -shadowBlurPx;
                              shadowY = shadowBlurPx;
                              break;
                            case 'bottom-right':
                              shadowX = shadowBlurPx;
                              shadowY = shadowBlurPx;
                              break;
                            case 'all':
                              // 四周投影
                              shadowX = 0;
                              shadowY = 0;
                              break;
                          }
                          imageContainerStyle.boxShadow = `${shadowX}px ${shadowY}px ${shadowBlurPx}px ${fc.shadowColor}`;
                        }
                        
                        return (
                          <div key={frameKey} style={containerStyle} className="relative">
                            <div style={borderStyle} className="relative">
                              {/* 模糊背景层 */}
                              {fc.colorType === 'blur' && (() => {
                                // 根据预览尺寸与原图尺寸的比例缩放模糊值，使预览效果和导出一致
                                const blurAmount = fc.blurAmount || 20;
                                const scaledBlur = imageSize && displaySize
                                  ? blurAmount * (displaySize.width / imageSize.width)
                                  : blurAmount;
                                return (
                                <div style={{
                                  position: 'absolute',
                                  top: 0,
                                  left: 0,
                                  right: 0,
                                  bottom: 0,
                                  overflow: 'hidden',
                                  zIndex: 0,
                                }}>
                                  <div
                                    style={{
                                      position: 'absolute',
                                      top: 0,
                                      left: 0,
                                      right: 0,
                                      bottom: 0,
                                      backgroundImage: `url(${currentImage})`,
                                      backgroundSize: 'cover',
                                      backgroundPosition: 'center',
                                      filter: `blur(${scaledBlur}px)`,
                                      transform: 'scale(1.2)',
                                    }}
                                  />
                                </div>
                              );
                              })()}
                              <div style={imageContainerStyle} className="relative">
                                <img
                                  ref={imageRef}
                                  src={currentImage || ''}
                                  alt="预览"
                                  className="max-w-full max-h-[500px] block"
                                  style={{ display: 'block' }}
                                  onLoad={() => {
                                    if (imageRef.current) {
                                      setDisplaySize({
                                        width: imageRef.current.offsetWidth,
                                        height: imageRef.current.offsetHeight
                                      });
                                    }
                                  }}
                                />
                              </div>
                              {/* 水印叠加层：与图片区域对齐，但允许溢出到边框区域 */}
                              <div style={{
                                position: 'absolute',
                                top: `${topWidthPx}px`,
                                left: `${sideWidthPx}px`,
                                width: displaySize ? `${displaySize.width}px` : '100%',
                                height: displaySize ? `${displaySize.height}px` : '100%',
                                overflow: 'visible',
                                zIndex: 2,
                                pointerEvents: 'none',
                              }}>
                                {/* 显示水印预览 */}
                                {watermarks.map((w, index) => {
                                  if (w.content === '__WHITE_FRAME__') {
                                    return null;
                                  }
                        
                        // 文字水印
                        if (w.type === 'text') {
                          let displayText = w.content || '';
                          if (w.subType === 'exif' && w.exifConfig) {
                            displayText = w.exifConfig.fields
                              .map(field => exifDataLoaded ? (exifFields[field] || null) : (exifLabels[field] || field))
                              .filter(v => v)
                              .join(w.exifConfig.separator);
                          }
                          
                          // 计算实际字体大小（百分比相对于显示宽度）
                          const watermarkFontSize = w.fontSize ?? 3;
                          const actualFontSize = displaySize ? (watermarkFontSize / 100) * displaySize.width : watermarkFontSize;
                          
                          return (
                            <div
                              key={index}
                              className={selectedWatermarkIndex === index ? 'ring-2 ring-blue-500' : ''}
                              style={{
                                position: 'absolute',
                                left: `${w.x}%`,
                                top: `${w.y}%`,
                                fontSize: `${actualFontSize}px`,
                                color: w.color,
                                opacity: w.opacity,
                                pointerEvents: 'none',
                                transform: `translate(-${w.x}%, -${w.y}%)`,
                                fontFamily: w.fontFamily || 'Arial',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {displayText}
                            </div>
                          );
                        }
                        
                        // 图片水印
                        if (w.type === 'image' && w.imageUrl) {
                          return (
                            <div
                              key={index}
                              className={selectedWatermarkIndex === index ? 'ring-2 ring-blue-500' : ''}
                              style={{
                                position: 'absolute',
                                left: `${w.x}%`,
                                top: `${w.y}%`,
                                width: `${w.width}%`,
                                height: `${w.height}%`,
                                opacity: w.opacity,
                                pointerEvents: 'none',
                                transform: `translate(-${w.x}%, -${w.y}%)`,
                              }}
                            >
                              <img
                                src={`http://localhost:5001${w.imageUrl}`}
                                alt="图片水印"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          );
                        }
                        
                        return null;
                      })}
                      
                      {/* 显示正在添加的图片水印预览（仅新增时，编辑时由watermarks数组渲染） */}
                      {previewImageWatermark && selectedWatermarkIndex === null && (
                        <div
                          className="ring-2 ring-green-500 rounded"
                          style={{
                            position: 'absolute',
                            left: `${previewImageWatermark.x}%`,
                            top: `${previewImageWatermark.y}%`,
                            width: `${previewImageWatermark.width}%`,
                            height: `${previewImageWatermark.height}%`,
                            opacity: opacity,
                            pointerEvents: 'none',
                            transform: `translate(-${previewImageWatermark.x}%, -${previewImageWatermark.y}%)`,
                          }}
                        >
                          <img
                            src={`http://localhost:5001${previewImageWatermark.imageUrl}`}
                            alt="水印预览"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}
                      
                      {/* 实时文字水印预览（未添加时） */}
                      {watermarkCategory === 'text' && selectedWatermarkIndex === null && textInput.trim() && textWatermarkType === 'custom' && (() => {
                        const previewFontSize = displaySize ? (fontSize / 100) * displaySize.width : fontSize;
                        return (
                          <div
                            className="ring-2 ring-green-400 ring-dashed"
                            style={{
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              fontSize: `${previewFontSize}px`,
                              color: textColor,
                              opacity: opacity,
                              pointerEvents: 'none',
                              transform: 'translate(-50%, -50%)',
                              fontFamily: selectedFont?.name || 'Arial',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {textInput}
                          </div>
                        );
                      })()}
                              </div>
                            </div>
                          </div>
                        );
                      }
                      
                      // 没有边框时的默认渲染
                      return (
                        <div className="relative">
                          <img
                            ref={imageRef}
                            src={currentImage || ''}
                            alt="预览"
                            className="max-w-full max-h-[500px] rounded shadow-lg"
                            onLoad={() => {
                              if (imageRef.current) {
                                setDisplaySize({
                                  width: imageRef.current.offsetWidth,
                                  height: imageRef.current.offsetHeight
                                });
                              }
                            }}
                          />
                          {/* 显示水印预览 */}
                          {watermarks.map((w, index) => {
                            if (w.content === '__WHITE_FRAME__') {
                              return null;
                            }
                            
                            // 文字水印
                            if (w.type === 'text') {
                              let displayText = w.content || '';
                              if (w.subType === 'exif' && w.exifConfig) {
                                displayText = w.exifConfig.fields
                                  .map(field => exifDataLoaded ? (exifFields[field] || null) : (exifLabels[field] || field))
                                  .filter(v => v)
                                  .join(w.exifConfig.separator);
                              }
                              
                              // 计算实际字体大小（百分比相对于显示宽度）
                              const watermarkFontSize = w.fontSize ?? 3;
                              const actualFontSize = displaySize ? (watermarkFontSize / 100) * displaySize.width : watermarkFontSize;
                              
                              return (
                                <div
                                  key={index}
                                  className={selectedWatermarkIndex === index ? 'ring-2 ring-blue-500' : ''}
                                  style={{
                                    position: 'absolute',
                                    left: `${w.x}%`,
                                    top: `${w.y}%`,
                                    fontSize: `${actualFontSize}px`,
                                    color: w.color,
                                    opacity: w.opacity,
                                    pointerEvents: 'none',
                                    transform: `translate(-${w.x}%, -${w.y}%)`,
                                    fontFamily: w.fontFamily || 'Arial',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {displayText}
                                </div>
                              );
                            }
                            
                            // 图片水印
                            if (w.type === 'image' && w.imageUrl) {
                              return (
                                <div
                                  key={index}
                                  className={selectedWatermarkIndex === index ? 'ring-2 ring-blue-500' : ''}
                                  style={{
                                    position: 'absolute',
                                    left: `${w.x}%`,
                                    top: `${w.y}%`,
                                    width: `${w.width}%`,
                                    height: `${w.height}%`,
                                    opacity: w.opacity,
                                    pointerEvents: 'none',
                                    transform: `translate(-${w.x}%, -${w.y}%)`,
                                  }}
                                >
                                  <img
                                    src={`http://localhost:5001${w.imageUrl}`}
                                    alt="图片水印"
                                    className="w-full h-full object-contain"
                                  />
                                </div>
                              );
                            }
                            
                            return null;
                          })}
                          
                          {/* 显示正在添加的图片水印预览（仅新增时） */}
                          {previewImageWatermark && selectedWatermarkIndex === null && (
                            <div
                              className="ring-2 ring-green-500 rounded"
                              style={{
                                position: 'absolute',
                                left: `${previewImageWatermark.x}%`,
                                top: `${previewImageWatermark.y}%`,
                                width: `${previewImageWatermark.width}%`,
                                height: `${previewImageWatermark.height}%`,
                                opacity: opacity,
                                pointerEvents: 'none',
                                transform: `translate(-${previewImageWatermark.x}%, -${previewImageWatermark.y}%)`,
                              }}
                            >
                              <img
                                src={`http://localhost:5001${previewImageWatermark.imageUrl}`}
                                alt="水印预览"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          )}
                          
                          {/* 实时文字水印预览（未添加时） */}
                          {watermarkCategory === 'text' && selectedWatermarkIndex === null && textInput.trim() && textWatermarkType === 'custom' && (() => {
                            const previewFontSize = displaySize ? (fontSize / 100) * displaySize.width : fontSize;
                            return (
                              <div
                                className="ring-2 ring-green-400 ring-dashed"
                                style={{
                                  position: 'absolute',
                                  left: '50%',
                                  top: '50%',
                                  fontSize: `${previewFontSize}px`,
                                  color: textColor,
                                  opacity: opacity,
                                  pointerEvents: 'none',
                                  transform: 'translate(-50%, -50%)',
                                  fontFamily: selectedFont?.name || 'Arial',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {textInput}
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="text-center text-white/30">
                    <Upload className="w-16 h-16 mx-auto mb-4" />
                    <p className="text-lg mb-2 text-white/50">拖放图片到这里</p>
                    <p className="text-sm text-white/30">或点击左侧"选择图片"按钮上传</p>
                  </div>
                )}
              </div>

              {currentImage && (
                <div className="mt-4 flex flex-col items-center gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSelectExportDir}
                      className="px-4 py-2 text-sm font-medium text-white bg-white/5 border border-white/10 rounded hover:bg-white/10"
                    >
                      📁 {exportDirName ? `导出到: ${exportDirName}` : '选择导出目录'}
                    </button>
                    <button
                      onClick={handleProcess}
                      disabled={processing || watermarks.length === 0}
                      className="px-6 py-3 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 disabled:bg-gray-600"
                    >
                      {processing ? '处理中...' : '✓ 应用水印并导出'}
                    </button>
                  </div>
                  {exportDirName && (
                    <p className="text-xs text-white/30">将导出到: {exportDirName}/</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar - Watermarks List */}
          <div className="lg:col-span-1">
            {watermarks.length > 0 && (
              <div className="bg-white/5 rounded-xl border border-white/10 p-4 sticky top-4">
                <h3 className="font-semibold text-white mb-3">📝 已添加的水印 ({watermarks.length})</h3>
                <div className="space-y-3 max-h-[600px] overflow-y-auto">
                  {watermarks.map((w, index) => (
                    <div
                      key={index}
                      className={`p-3 rounded-xl border-2 transition-all ${
                        selectedWatermarkIndex === index
                          ? 'border-white/40 bg-white/10'
                          : 'border-white/10 bg-white/5 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-sm truncate text-white">
                          {getWatermarkDisplayName(w)}
                        </span>
                        <div className="flex space-x-1">
                          {(w.type === 'text' || w.type === 'image') && w.content !== '__WHITE_FRAME__' && (
                            <button
                              onClick={() => setSelectedWatermarkIndex(index)}
                              className={`px-2 py-1 text-xs rounded ${
                                selectedWatermarkIndex === index
                                  ? 'text-white bg-white/30'
                                  : 'text-white/60 bg-white/5 hover:bg-white/10'
                              }`}
                            >
                              {selectedWatermarkIndex === index ? '编辑中...' : '编辑'}
                            </button>
                          )}
                          <button
                            onClick={() => {
                              removeWatermark(index);
                              if (selectedWatermarkIndex === index) {
                                handleCancelEdit();
                              }
                            }}
                            className="px-2 py-1 text-xs text-red-400 bg-red-900/30 rounded hover:bg-red-900/50"
                          >
                            删除
                          </button>
                        </div>
                      </div>

                      {/* 位置调整 */}
                      {w.content !== '__WHITE_FRAME__' && (
                        <div className="space-y-2 text-xs">
                          {/* 快捷对齐按钮 */}
                          <div className="flex gap-1">
                            <button
                              onClick={() => handleUpdatePosition(index, 0, w.y)}
                              className={`flex-1 px-1 py-0.5 rounded text-xs ${w.x === 0 ? 'bg-white/15 text-white' : 'bg-white/5 text-white/50 hover:bg-white/10'}`}
                            >
                              左对齐
                            </button>
                            <button
                              onClick={() => handleUpdatePosition(index, 50, w.y)}
                              className={`flex-1 px-1 py-0.5 rounded text-xs ${w.x === 50 ? 'bg-white/15 text-white' : 'bg-white/5 text-white/50 hover:bg-white/10'}`}
                            >
                              居中
                            </button>
                            <button
                              onClick={() => handleUpdatePosition(index, 100, w.y)}
                              className={`flex-1 px-1 py-0.5 rounded text-xs ${w.x === 100 ? 'bg-white/15 text-white' : 'bg-white/5 text-white/50 hover:bg-white/10'}`}
                            >
                              右对齐
                            </button>
                          </div>
                          <div>
                            <label className="text-white/50">水平位置: {w.x}%</label>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={w.x}
                              onChange={(e) => handleUpdatePosition(index, Number(e.target.value), w.y)}
                              className="w-full h-1"
                            />
                          </div>
                          <div>
                            <label className="text-white/50">垂直位置: {w.y}%</label>
                            <input
                              type="range"
                              min={yMin}
                              max={yMax}
                              value={w.y}
                              onChange={(e) => handleUpdatePosition(index, w.x, Number(e.target.value))}
                              className="w-full h-1"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Save Template Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4 text-white">发布为新模板</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">
                  模板名称
                </label>
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                  placeholder="例如：公司Logo左下角"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">
                  描述（可选）
                </label>
                <textarea
                  value={templateDescInput}
                  onChange={(e) => setTemplateDescInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                  rows={3}
                  placeholder="描述这个模板的用途"
                />
              </div>
              <div className="flex items-center">
                <input
                  id="template-public"
                  type="checkbox"
                  className="mr-2"
                  checked={templateIsPublic}
                  onChange={(e) => setTemplateIsPublic(e.target.checked)}
                />
                <label htmlFor="template-public" className="text-sm text-white/60">
                  发布到公开模板库（其他用户可见）
                </label>
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowSaveModal(false)}
                className="px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded hover:bg-white/15"
              >
                取消
              </button>
              <button
                onClick={handleSaveTemplate}
                className="px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded hover:bg-gray-800"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 隐藏的canvas用于颜色提取 */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
