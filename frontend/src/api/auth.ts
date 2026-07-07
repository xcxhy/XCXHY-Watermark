import apiClient from './client';

export const authApi = {
  login: (username: string, password: string) =>
    apiClient.post('/auth/login', { username, password }),

  register: (username: string, email: string, password: string) =>
    apiClient.post('/auth/register', { username, email, password }),

  getMe: () =>
    apiClient.get('/auth/me'),

  changePassword: (oldPassword: string, newPassword: string) =>
    apiClient.put('/auth/password', { oldPassword, newPassword }),
};

export const adminApi = {
  getUsers: () =>
    apiClient.get('/admin/users'),

  createUser: (data: { username: string; email: string; password: string; role?: string }) =>
    apiClient.post('/admin/users', data),

  deleteUser: (id: string) =>
    apiClient.delete(`/admin/users/${id}`),

  resetPassword: (id: string, newPassword: string) =>
    apiClient.put(`/admin/users/${id}/reset-password`, { newPassword }),

  deleteTemplate: (id: string) =>
    apiClient.delete(`/admin/templates/${id}`),

  // Hero image management
  getHeroImage: () =>
    apiClient.get('/admin/hero'),

  uploadHeroImage: (base64Data: string) =>
    apiClient.post('/admin/hero', { image: base64Data }),

  deleteHeroImage: () =>
    apiClient.delete('/admin/hero'),
};
