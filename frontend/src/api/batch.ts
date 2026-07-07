import apiClient from './client';
import type { BatchJob } from '@/types';

// 获取 API 基础 URL（与 client.ts 保持一致）
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const batchApi = {
  // 批量处理图片
  processBatch: async (
    files: File[],
    templateId: string,
    onProgress?: (progress: number) => void
  ): Promise<{ files: Array<{url: string, filename: string}> }> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('images', file);
    });
    formData.append('templateId', templateId);

    const response = await apiClient.post('/batch/process', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (progressEvent) => {
        if (progressEvent.total) {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress?.(percentCompleted);
        }
      },
    });
    return response.data;
  },

  // 批量处理图片（使用自定义配置 + per-image 覆盖）— SSE 流式返回
  processBatchWithConfig: async (
    files: File[],
    config: { watermarks: any[]; frame?: any },
    imageOverrides?: Record<string, { watermarks: any[]; frame?: any }>,
    onImageDone?: (index: number, total: number, filename: string, url: string) => void,
    onError?: (index: number, filename: string, error: string) => void
  ): Promise<{ files: Array<{ url: string; filename: string }> }> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('images', file);
    });
    formData.append('config', JSON.stringify(config));
    if (imageOverrides && Object.keys(imageOverrides).length > 0) {
      formData.append('imageOverrides', JSON.stringify(imageOverrides));
    }

    // 使用 fetch 直接请求，解析 SSE 事件流
    const response = await fetch(`${API_BASE_URL}/batch/process`, {
      method: 'POST',
      body: formData,
      credentials: 'include',
    });

    if (!response.ok || !response.body) {
      throw new Error(`请求失败: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = '';
    const processedFiles: Array<{ url: string; filename: string }> = [];

    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      // 保留最后一个可能不完整的行
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
          // 空行表示一个事件结束
          currentEvent = '';
          continue;
        }
        if (trimmed.startsWith('event:')) {
          currentEvent = trimmed.slice(6).trim();
        } else if (trimmed.startsWith('data:')) {
          const dataStr = trimmed.slice(5).trim();
          try {
            const data = JSON.parse(dataStr);
            switch (currentEvent) {
              case 'imageDone':
                processedFiles.push({
                  url: data.url || '',
                  filename: data.filename,
                });
                onImageDone?.(data.index, data.total, data.filename, data.url || '');
                break;
              case 'imageError':
                onError?.(data.index, data.filename, data.error);
                break;
              default:
                break;
            }
          } catch {
            // 忽略解析错误
          }
        }
      }
    }

    return { files: processedFiles };
  },

  // 创建批量任务
  createBatchJob: async (files: File[], templateId?: string): Promise<BatchJob> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('images', file);
    });
    if (templateId) {
      formData.append('templateId', templateId);
    }

    const response = await apiClient.post('/batch', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // 获取批量任务状态
  getBatchJob: async (id: string): Promise<BatchJob> => {
    const response = await apiClient.get(`/batch/${id}`);
    return response.data;
  },

  // 下载批量处理结果
  downloadResults: async (id: string): Promise<Blob> => {
    const response = await apiClient.get(`/batch/${id}/download`, {
      responseType: 'blob',
    });
    return response.data;
  },
};
