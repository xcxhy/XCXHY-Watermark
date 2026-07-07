import apiClient from './client';
import type { Album, AlbumWithImages } from '@/types';

export interface UploadResult {
  uploaded: { url: string; filename: string; id: string }[];
  failed: { filename: string; error: string }[];
  total: number;
  failedCount: number;
}

export const portfolioApi = {
  // 获取当前用户的画册列表
  getAlbums: async (): Promise<Album[]> => {
    const res = await apiClient.get('/portfolio/albums');
    return res.data;
  },

  // 创建画册
  createAlbum: async (data: { name: string; description?: string }): Promise<Album> => {
    const res = await apiClient.post('/portfolio/albums', data);
    return res.data;
  },

  // 获取画册详情（含图片列表）
  getAlbum: async (id: string): Promise<AlbumWithImages> => {
    const res = await apiClient.get(`/portfolio/albums/${id}`);
    return res.data;
  },

  // 更新画册
  updateAlbum: async (id: string, data: { name?: string; description?: string }): Promise<Album> => {
    const res = await apiClient.put(`/portfolio/albums/${id}`, data);
    return res.data;
  },

  // 删除画册
  deleteAlbum: async (id: string): Promise<void> => {
    await apiClient.delete(`/portfolio/albums/${id}`);
  },

  // 上传图片到画册
  uploadImages: async (albumId: string, files: File[]): Promise<UploadResult> => {
    const formData = new FormData();
    files.forEach(file => formData.append('images', file));

    const res = await apiClient.post(`/portfolio/albums/${albumId}/images`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 120000, // 上传超时 2 分钟
    });
    return res.data;
  },

  // 删除单张图片
  deleteImage: async (imageId: string, albumId: string): Promise<void> => {
    await apiClient.delete(`/portfolio/images/${imageId}`, {
      params: { albumId },
    });
  },
};
