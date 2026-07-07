import apiClient from './client';
import type { ExifField } from '@/types';

export const imageApi = {
  // 上传图片
  uploadImage: async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('image', file);

    const response = await apiClient.post('/images/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data.url;
  },

  // 处理单张图片
  processImage: async (imageUrl: string, config: any, signal?: AbortSignal): Promise<string> => {
    const response = await apiClient.post('/images/process', {
      imageUrl,
      config,
    }, { signal });
    return response.data.url;
  },

  // 获取图片EXIF信息
  getExifData: async (imageUrl: string): Promise<{
    fields: Record<ExifField, string | null>;
    labels: Record<ExifField, string>;
  }> => {
    const response = await apiClient.get('/exif', {
      params: { imageUrl },
    });
    return response.data;
  },
};
