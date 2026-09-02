import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Image, Upload, Camera, X } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useToast } from '@/components/Toast';
import { adminApi } from '@/api/auth';
import { portfolioApi } from '@/api/portfolio';
import type { Album } from '@/types';
import type { AxiosResponse } from 'axios';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5001');

export default function Home() {
  const user = useAuthStore(s => s.user);
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const logout = useAuthStore(s => s.logout);
  const changePassword = useAuthStore(s => s.changePassword);
  const { toast } = useToast();
  const navigate = useNavigate();
  const [heroUrl, setHeroUrl] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [albums, setAlbums] = useState<Album[]>([]);

  const loadAlbums = useCallback(async () => {
    try { const data = await portfolioApi.getAlbums(); setAlbums(data); } catch {}
  }, []);

  useEffect(() => { loadAlbums(); }, [loadAlbums]);

  const fullUrl = (path: string) => {
    if (path.startsWith('http')) return path;
    return `${API_BASE}${path}`;
  };

  useEffect(() => {
    adminApi.getHeroImage().then((res: AxiosResponse<{ url: string | null }>) => {
      if (res.data.url) {
        setHeroUrl(fullUrl(res.data.url) + '?t=' + Date.now());
      }
    }).catch(() => {});
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      alert('图片大小不能超过 50MB，请压缩后重试');
      return;
    }

    setUploading(true);
    try {
      // Convert file to base64
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });

      const res = await adminApi.uploadHeroImage(base64);
      setHeroUrl(fullUrl(res.data.url) + '?t=' + Date.now());
      setShowUpload(false);
    } catch (err: any) {
      if (err?.response?.status === 413) {
        alert('图片过大，请压缩至 50MB 以内后重试');
      } else {
        alert('上传失败，请重试');
      }
      console.error('Failed to upload hero image:', err);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveHero = async () => {
    try {
      await adminApi.deleteHeroImage();
      setHeroUrl(null);
    } catch (err) {
      console.error('Failed to remove hero image:', err);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) { toast('密码至少 6 个字符', 'error'); return; }
    if (newPwd !== confirmPwd) { toast('两次输入的密码不一致', 'error'); return; }
    try {
      await changePassword(oldPwd, newPwd);
      toast('密码修改成功', 'success');
      setShowChangePwd(false);
      setOldPwd(''); setNewPwd(''); setConfirmPwd('');
    } catch (err: any) {
      toast(err.response?.data?.error || '修改失败', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#000] overflow-x-hidden">
      {/* Header - Fixed, dark, minimal */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-sm border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <Link to="/">
              <img
                src={`${API_BASE}/uploads/hero/logo.svg`}
                alt="Logo"
                className="h-12 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            </Link>
            <nav className="flex items-center gap-6">
              <div className="relative group">
                <Link to="/portfolio" className="flex items-center gap-1 text-white/60 hover:text-white text-sm transition-colors cursor-pointer">
                  作品集
                  <svg className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity -mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </Link>
                <div className="absolute top-full left-1/2 -translate-x-1/2 pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                  <div className="absolute -top-3 left-0 right-0 h-3" />
                  <div className="relative flex flex-col items-start gap-0.5">
                    <div className="w-6 h-px bg-white/20" />
                    {albums.map(album => (
                      <Link
                        key={album.id}
                        to={`/portfolio?album=${album.id}`}
                        className="text-white/40 hover:text-white text-sm transition-colors whitespace-nowrap"
                      >
                        {album.name}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
              <Link to="/about" className="text-white/60 hover:text-white text-sm transition-colors">
                简介
              </Link>
              <Link to="/editor" className="text-white/60 hover:text-white text-sm transition-colors">
                图片编辑
              </Link>
              <Link to="/templates" className="text-white/60 hover:text-white text-sm transition-colors">
                我的模板
              </Link>
              {user?.role === 'admin' && (
                <div className="relative group">
                  <button className="flex items-center gap-1 text-white/60 hover:text-white text-sm transition-colors cursor-pointer">
                    管理
                    <svg className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity -mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div className="absolute top-full left-1/2 -translate-x-1/2 pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                    {/* Invisible bridge to prevent flicker */}
                    <div className="absolute -top-3 left-0 right-0 h-3" />
                    <div className="relative flex flex-col items-start gap-0.5">
                      <div className="w-6 h-px bg-white/20" />
                      <Link to="/admin" className="text-white/40 hover:text-white text-sm transition-colors whitespace-nowrap">
                        管理面板
                      </Link>
                      <Link to="/copywriting" className="text-white/40 hover:text-white text-sm transition-colors whitespace-nowrap">
                        图片分类
                      </Link>
                    </div>
                  </div>
                </div>
              )}
              <div className="w-px h-4 bg-white/20"></div>
              {isAuthenticated ? (
                <div className="relative group">
                  <span className="text-sm text-white/50 cursor-pointer">{user?.username}</span>
                  <div className="absolute top-full right-0 pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                    <div className="absolute -top-3 left-0 right-0 h-3" />
                    <div className="relative flex flex-col items-end gap-1">
                      <button
                        onClick={() => setShowChangePwd(true)}
                        className="text-white/40 hover:text-white text-sm transition-colors whitespace-nowrap"
                      >
                        修改密码
                      </button>
                      <button
                        onClick={() => { logout(); navigate('/login'); }}
                        className="text-white/40 hover:text-white text-sm transition-colors whitespace-nowrap"
                      >
                        退出登录
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <Link to="/login" className="text-white/60 hover:text-white text-sm transition-colors">
                  登录
                </Link>
              )}
            </nav>
          </div>
        </div>
      </header>

      {/* Hero - centered full-screen photo */}
      <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden pt-16">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/60" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(255,255,255,0.02)_0%,_transparent_70%)]" />

        {heroUrl ? (
          <div className="relative z-10 w-full h-screen flex items-center justify-center">
            <div className="relative flex items-center justify-center" style={{ maxHeight: '80vh', maxWidth: '80vw' }}>
              <img
                src={heroUrl}
                alt="Home Hero"
                className="object-contain rounded-lg shadow-2xl"
                style={{ maxHeight: '80vh', maxWidth: '80vw' }}
              />
              {/* Admin controls */}
              {user?.role === 'admin' && (
                <>
                  <button
                    onClick={() => setShowUpload(true)}
                    className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg text-white/70 hover:text-white hover:bg-white/20 transition-all text-sm"
                    disabled={uploading}
                  >
                    <Camera className="w-4 h-4" />
                    {uploading ? '上传中...' : '更换封面'}
                  </button>
                  <button
                    onClick={handleRemoveHero}
                    className="absolute top-3 right-3 z-20 p-2 bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg text-white/50 hover:text-white hover:bg-white/20 transition-all"
                    title="移除封面"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="relative z-10 text-center max-w-xl mx-auto px-4">
            <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center mx-auto mb-8">
              <Image className="w-9 h-9 text-white/30" />
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold text-white/80 mb-4 tracking-tight">
              XCXHY
            </h1>
            <p className="text-lg text-white/30 font-light mb-8">
              记录每一刻光影
            </p>
            {user?.role === 'admin' && (
              <button
                onClick={() => setShowUpload(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 border border-white/20 rounded-lg text-white/70 hover:text-white hover:bg-white/15 transition-all"
                disabled={uploading}
              >
                <Upload className="w-4 h-4" />
                {uploading ? '上传中...' : '上传封面照片'}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Change Password Modal */}
      {showChangePwd && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[60]" onClick={() => setShowChangePwd(false)}>
          <div className="bg-[#111] border border-white/10 rounded-2xl p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-white">修改密码</h3>
              <button onClick={() => setShowChangePwd(false)} className="text-white/40 hover:text-white/70 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">旧密码</label>
                <input type="password" value={oldPwd} onChange={e => setOldPwd(e.target.value)} required
                  className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">新密码</label>
                <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} required
                  className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 text-sm" placeholder="至少 6 个字符" />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">确认新密码</label>
                <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} required
                  className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 text-sm" />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowChangePwd(false)} className="px-4 py-2 text-sm text-white/60 hover:text-white transition-colors">取消</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-white text-black rounded-lg hover:bg-white/90 transition-colors">确认修改</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[60]">
          <div className="bg-[#111] border border-white/10 rounded-2xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-white">上传封面照片</h3>
              <button onClick={() => setShowUpload(false)} className="text-white/40 hover:text-white/70 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-white/10 rounded-xl p-12 text-center cursor-pointer hover:border-white/25 transition-colors"
            >
              <Upload className="w-10 h-10 text-white/20 mx-auto mb-4" />
              <p className="text-white/50 text-sm mb-1">点击选择照片</p>
              <p className="text-white/20 text-xs">JPG、PNG、WebP，最大 50MB</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
            />
          </div>
        </div>
      )}
    </div>
  );
}
