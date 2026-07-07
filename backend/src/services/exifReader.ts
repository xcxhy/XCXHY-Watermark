import exifr from 'exifr';
import type { ExifField } from '../types/index.js';

// EXIF字段的友好名称映射
export const EXIF_FIELD_LABELS: Record<ExifField, string> = {
  Make: '相机品牌',
  Model: '相机型号',
  LensMake: '镜头品牌',
  LensModel: '镜头型号',
  FNumber: '光圈',
  ExposureTime: '快门速度',
  ISO: 'ISO',
  FocalLength: '焦距',
  DateTimeOriginal: '拍摄时间',
  Artist: '作者',
  Copyright: '版权',
};

// 格式化EXIF值
function formatExifValue(field: ExifField, value: any): string {
  if (value === undefined || value === null) {
    return '';
  }

  switch (field) {
    case 'FNumber':
      return `f/${value}`;
    
    case 'ExposureTime':
      if (value < 1) {
        return `1/${Math.round(1 / value)}s`;
      }
      return `${value}s`;
    
    case 'ISO':
      return `ISO ${value}`;
    
    case 'FocalLength':
      return `${Math.round(value)}mm`;
    
    case 'DateTimeOriginal':
      if (value instanceof Date) {
        return value.toLocaleString('zh-CN');
      }
      return String(value);
    
    default:
      return String(value);
  }
}

// 解析图片EXIF信息
export async function readExif(imagePath: string): Promise<Record<string, any>> {
  try {
    const exif = await exifr.parse(imagePath, {
      pick: [
        'Make',
        'Model',
        'LensMake',
        'LensModel',
        'FNumber',
        'ExposureTime',
        'ISO',
        'FocalLength',
        'DateTimeOriginal',
        'Artist',
        'Copyright',
      ],
    });
    
    return exif || {};
  } catch (error) {
    console.error('读取EXIF信息失败:', error);
    return {};
  }
}

// EXIF字段默认值（当图片缺少对应信息时使用）
const DEFAULT_EXIF_VALUES: Record<string, any> = {
  Make: 'Lumix',
  Model: 'S5 II',
  LensMake: 'Lumix',
  LensModel: '70-200 F2.8',
  FNumber: 4,
  ExposureTime: 1/100,
  ISO: 100,
  FocalLength: 100,
  DateTimeOriginal: new Date(),
  Artist: 'XCXHY',
  Copyright: '© XCXHY',
};

// 根据配置生成EXIF水印文本
export async function generateExifWatermarkText(
  imagePath: string,
  fields: ExifField[],
  separator: string = ' | '
): Promise<string> {
  const exif = await readExif(imagePath);
  
  const values = fields
    .map(field => {
      const value = exif[field] ?? DEFAULT_EXIF_VALUES[field];
      if (value === undefined || value === null) {
        return null;
      }
      return formatExifValue(field, value);
    })
    .filter(v => v !== null && v !== '');
  
  return values.join(separator);
}

// 获取所有可用的EXIF字段及其值
export async function getAvailableExifFields(imagePath: string): Promise<Record<ExifField, string | null>> {
  const exif = await readExif(imagePath);
  const result: Record<string, string | null> = {};
  
  const fields: ExifField[] = [
    'Make',
    'Model',
    'LensModel',
    'FNumber',
    'ExposureTime',
    'ISO',
    'FocalLength',
    'DateTimeOriginal',
    'Artist',
    'Copyright',
  ];
  
  fields.forEach(field => {
    const value = exif[field];
    result[field] = value ? formatExifValue(field, value) : null;
  });
  
  return result as Record<ExifField, string | null>;
}
