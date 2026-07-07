import { create } from 'zustand';
import apiClient from '@/api/client';

interface User {
  id: string;
  username: string;
  email: string;
  phone?: string;
  role: 'admin' | 'regular';
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;

  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string, phone?: string) => Promise<void>;
  logout: () => void;
  initialize: () => void;
  isAdmin: () => boolean;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem('auth_token'),
  isAuthenticated: !!localStorage.getItem('auth_token'),

  initialize: () => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      apiClient.get('/auth/me', { headers: { Authorization: `Bearer ${token}` } })
        .then(res => {
          set({ user: res.data, token, isAuthenticated: true });
        })
        .catch(() => {
          localStorage.removeItem('auth_token');
          set({ user: null, token: null, isAuthenticated: false });
        });
    }
  },

  login: async (username, password) => {
    const res = await apiClient.post('/auth/login', { username, password });
    const { token, user } = res.data;
    localStorage.setItem('auth_token', token);
    set({ user, token, isAuthenticated: true });
  },

  register: async (username, email, password, phone) => {
    const res = await apiClient.post('/auth/register', { username, email, phone, password });
    const { token, user } = res.data;
    localStorage.setItem('auth_token', token);
    set({ user, token, isAuthenticated: true });
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    set({ user: null, token: null, isAuthenticated: false });
  },

  isAdmin: () => get().user?.role === 'admin',

  changePassword: async (oldPassword, newPassword) => {
    await apiClient.put('/auth/password', { oldPassword, newPassword });
  },
}));
