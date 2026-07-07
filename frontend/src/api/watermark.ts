import apiClient from './client';

export type WatermarkCategory = 'logo' | 'signature';

export const watermarkApi = {
  // 上传水印图片
  uploadWatermark: async (file: File, category: WatermarkCategory = 'logo'): Promise<{
    url: string;
    filename: string;
    originalName: string;
    size: number;
    category: string;
  }> => {
    const formData = new FormData();
    formData.append('watermark', file);

    const response = await apiClient.post(`/watermarks/upload?category=${category}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // 获取水印图片列表
  getWatermarks: async (category: WatermarkCategory = 'logo'): Promise<{
    watermarks: Array<{
      filename: string;
      url: string;
      size: number;
      createdAt: string;
      category: string;
    }>;
  }> => {
    const response = await apiClient.get(`/watermarks/list?category=${category}`);
    return response.data;
  },

  // 删除水印图片
  deleteWatermark: async (filename: string, category: WatermarkCategory = 'logo'): Promise<void> => {
    await apiClient.delete(`/watermarks/${filename}?category=${category}`);
  },
};
