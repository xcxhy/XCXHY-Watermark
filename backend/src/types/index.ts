// EXIF字段类型
export type ExifField =
  | 'Make'
  | 'Model'
  | 'LensMake'
  | 'LensModel'
  | 'FNumber'
  | 'ExposureTime'
  | 'ISO'
  | 'FocalLength'
  | 'DateTimeOriginal'
  | 'Artist'
  | 'Copyright';

// 用户角色
export type UserRole = 'admin' | 'regular';

// 用户类型
export interface User {
  id: string;
  username: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

// JWT解码后的token载荷
export interface DecodedToken {
  userId: string;
  username: string;
  role: UserRole;
  iat: number;
  exp: number;
}

// EXIF信息配置
export interface ExifWatermarkConfig {
  fields: ExifField[];
  separator: string;
}

// 模板配置类型（与前端保持一致）
export interface WatermarkConfig {
  type: 'text' | 'image';
  subType?: 'custom' | 'exif';
  content?: string;
  exifConfig?: ExifWatermarkConfig;
  frameConfig?: Omit<FrameConfig, 'type'>;
  imageUrl?: string;
  x: number; // 百分比 (0-100)
  y: number; // 百分比 (0-100)
  width?: number; // 百分比 (0-100)
  height?: number; // 百分比 (0-100)
  rotation?: number;
  opacity: number;
  fontSize?: number; // 百分比，相对于图片宽度 (0-100)
  fontFamily?: string;
  fontPath?: string;
  color?: string;
  fontWeight?: string;
}

// 边框颜色类型
export type FrameColorType = 'white' | 'black' | 'solid' | 'gradient' | 'blur';

// 投影位置类型
export type ShadowPosition = 'none' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'all';

export interface FrameConfig {
  type: 'frame';
  colorType: FrameColorType;
  solidColor?: string;
  gradientStart?: string;
  gradientEnd?: string;
  gradientAutoExtract?: boolean; // 是否自动提取渐变颜色
  gradientDirection?: 'vertical' | 'horizontal' | 'diagonal';
  blurAmount?: number;
  
  topWidth: number; // 百分比，相对于图片高度 (0-100)
  bottomWidth: number; // 百分比，相对于图片高度 (0-100)
  sideWidth: number; // 百分比，相对于图片宽度 (0-100)
  
  borderRadius: number; // 百分比，相对于图片最小边 (0-100)
  
  shadow: ShadowPosition;
  shadowBlur?: number; // 百分比，相对于图片宽度 (0-100)
  shadowColor?: string;
}

export interface Template {
  id: string;
  name: string;
  description?: string;
  thumbnail: string;
  previewImage: string; // 渲染后的水印效果图（用于模板卡片展示）
  config: {
    watermarks: WatermarkConfig[];
    frame?: FrameConfig;
  };
  createdAt: string;
  updatedAt: string;
  isPublic: boolean;
  owner?: string;
  sourceId?: string;       // 来源模板ID（克隆自公开模板时记录）
  downloadCount: number;   // 下载次数（仅对公开模板有意义）
  usageCount: number;
  likeCount: number;
}

export interface BatchJob {
  id: string;
  templateId?: string;
  totalImages: number;
  processedImages: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  results?: string[];
  createdAt: string;
  updatedAt: string;
}

// 作品集 - 画册
export interface Album {
  id: string;
  name: string;
  description?: string;
  coverImage?: string;
  imageCount: number;
  owner: string;
  createdAt: string;
  updatedAt: string;
}

// 作品集 - 画册中的图片
export interface AlbumImage {
  id: string;
  albumId: string;
  url: string;
  filename: string;
  size: number;
  width?: number;
  height?: number;
  createdAt: string;
}
