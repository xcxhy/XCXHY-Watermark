import apiClient from './client';
import type { Font } from '../types';

export const fontApi = {
  // 获取所有可用字体
  async getFonts(): Promise<Font[]> {
    const response = await apiClient.get('/fonts');
    return response.data.fonts;
  },
};
