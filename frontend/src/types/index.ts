// 字体类型
export interface FontFile {
  name: string;
  path: string;
  extension: 'ttf' | 'otf';
}

export interface Font {
  name: string;
  path: string;
  files: FontFile[];
}

// 用户类型
export interface User {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'regular';
}

// EXIF字段类型
export type ExifField = 
  | 'Make'           // 相机品牌
  | 'Model'          // 相机型号
  | 'LensMake'       // 镜头品牌
  | 'LensModel'      // 镜头型号
  | 'FNumber'        // 光圈
  | 'ExposureTime'   // 快门速度
  | 'ISO'            // ISO
  | 'FocalLength'    // 焦距
  | 'DateTimeOriginal' // 拍摄时间
  | 'Artist'         // 作者
  | 'Copyright';     // 版权

// EXIF信息配置
export interface ExifWatermarkConfig {
  fields: ExifField[];  // 选中的EXIF字段
  separator: string;    // 连接字符
}

// 模板配置类型
export interface WatermarkConfig {
  type: 'text' | 'image';
  subType?: 'custom' | 'exif'; // 文字水印子类型：自定义文本 或 EXIF信息
  content?: string;  // 文字内容（自定义文本时使用）
  exifConfig?: ExifWatermarkConfig; // EXIF配置（EXIF水印时使用）
  frameConfig?: Omit<FrameConfig, 'type'>; // 边框配置（当content='__WHITE_FRAME__'时使用）
  imageUrl?: string; // 图片URL
  x: number;         // X坐标（百分比）
  y: number;         // Y坐标（百分比）
  width?: number;    // 宽度（百分比）
  height?: number;   // 高度（百分比）
  rotation?: number; // 旋转角度
  opacity: number;   // 透明度 0-1
  fontSize?: number; // 字体大小（百分比，相对于图片宽度，如3表示3%）
  fontFamily?: string; // 字体名称
  fontPath?: string; // 字体文件路径
  color?: string;    // 文字颜色
  fontWeight?: string; // 字重
}

// 边框颜色类型
export type FrameColorType = 'white' | 'black' | 'solid' | 'gradient' | 'blur';

// 投影位置类型
export type ShadowPosition = 'none' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'all';

// 相框配置类型
export interface FrameConfig {
  type: 'frame';
  colorType: FrameColorType;     // 颜色类型
  solidColor?: string;           // 纯色颜色值
  gradientStart?: string;        // 渐变起始颜色（如果为空且gradientAutoExtract=true则自动提取）
  gradientEnd?: string;          // 渐变结束颜色（如果为空且gradientAutoExtract=true则自动提取）
  gradientAutoExtract?: boolean; // 是否自动提取渐变颜色
  gradientDirection?: 'vertical' | 'horizontal' | 'diagonal'; // 渐变方向
  blurAmount?: number;           // 模糊程度 (0-20)
  
  // 边框宽度设置（百分比，相对于图片尺寸）
  topWidth: number;              // 上边框宽度（百分比，相对于图片高度，如5表示5%）
  bottomWidth: number;           // 下边框宽度（百分比，相对于图片高度，如15表示15%）
  sideWidth: number;             // 左右边框宽度（百分比，相对于图片宽度，如5表示5%）

  // 圆角设置（百分比，相对于图片最小边）
  borderRadius: number;          // 圆角大小（百分比，0-30）
  
  // 投影设置
  shadow: ShadowPosition;        // 投影位置
  shadowBlur?: number;           // 投影模糊程度（百分比，相对于图片宽度，如2表示2%）
  shadowColor?: string;          // 投影颜色
}

// 模板类型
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
  downloadCount: number;   // 下载次数
  usageCount: number;  // 使用次数
  likeCount: number;   // 点赞数
}

// 批量处理任务
export interface BatchJob {
  id: string;
  templateId?: string;
  totalImages: number;
  processedImages: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  results?: string[];  // 处理结果URL列表
  createdAt: string;
  updatedAt: string;
}

// 作品集 - 画册
export interface Album {
  id: string;
  name: string;
  description?: string;
  coverImage?: string;  // 七牛云URL，默认第一张图片
  imageCount: number;
  owner: string;
  createdAt: string;
  updatedAt: string;
}

// 作品集 - 画册图片
export interface AlbumImage {
  id: string;
  albumId: string;
  url: string;       // 七牛云CDN URL
  filename: string;  // 原始文件名
  size: number;      // 文件大小(bytes)
  width?: number;
  height?: number;
  createdAt: string;
}

// 前端：画册 + 图片
export interface AlbumWithImages extends Album {
  images: AlbumImage[];
}
