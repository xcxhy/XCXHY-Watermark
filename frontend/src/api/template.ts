import apiClient from './client';
import type { Template } from '@/types';

export const templateApi = {
  // 获取所有模板（包括公开和私有）
  getAllTemplates: async (): Promise<Template[]> => {
    const response = await apiClient.get('/templates');
    return response.data;
  },

  // 获取所有公开模板
  getPublicTemplates: async (): Promise<Template[]> => {
    const response = await apiClient.get('/templates/public');
    return response.data;
  },

  // 获取个人模板（owner 从 JWT 提取）
  getPersonalTemplates: async (): Promise<Template[]> => {
    const response = await apiClient.get('/templates/personal');
    return response.data;
  },

  // 搜索所有模板（包括个人）
  searchAllTemplates: async (query: string): Promise<Template[]> => {
    const response = await apiClient.get('/templates/search/all', { params: { q: query } });
    return response.data;
  },

  // 获取模板详情
  getTemplate: async (id: string): Promise<Template> => {
    const response = await apiClient.get(`/templates/${id}`);
    return response.data;
  },

  // 创建模板（使用 FormData 上传图片生成预览）
  createTemplateWithImage: async (formData: FormData): Promise<Template> => {
    const apiBase = import.meta.env.VITE_API_URL || '/api';
    const token = localStorage.getItem('token');

    const res = await fetch(`${apiBase.replace(/\/+$/, '')}/api/templates`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Request failed' }));
      throw new Error(err.error || 'Failed to create template');
    }

    return res.json();
  },

  // 创建模板（向后兼容，无图片上传）
  createTemplate: async (template: Omit<Template, 'id' | 'createdAt' | 'updatedAt' | 'usageCount' | 'likeCount' | 'owner' | 'downloadCount'>): Promise<Template> => {
    const response = await apiClient.post('/templates', template);
    return response.data;
  },

  // 更新模板
  updateTemplate: async (id: string, template: Partial<Template>): Promise<Template> => {
    const response = await apiClient.put(`/templates/${id}`, template);
    return response.data;
  },

  // 删除模板
  deleteTemplate: async (id: string): Promise<void> => {
    await apiClient.delete(`/templates/${id}`);
  },

  // 下载模板（克隆到个人空间）
  cloneTemplate: async (id: string): Promise<{ template: Template; alreadyExisted: boolean }> => {
    const response = await apiClient.post(`/templates/${id}/clone`);
    return response.data;
  },

  // 发布模板（设为公开）
  publishTemplate: async (id: string): Promise<Template> => {
    const response = await apiClient.put(`/templates/${id}/publish`, {});
    return response.data;
  },

  // 取消发布模板（设为私有）
  unpublishTemplate: async (id: string): Promise<Template> => {
    const response = await apiClient.put(`/templates/${id}/unpublish`, {});
    return response.data;
  },

  // 点赞模板
  likeTemplate: async (id: string): Promise<void> => {
    await apiClient.post(`/templates/${id}/like`);
  },

  // 增加使用次数
  incrementUsage: async (id: string): Promise<void> => {
    await apiClient.post(`/templates/${id}/use`);
  },
};
