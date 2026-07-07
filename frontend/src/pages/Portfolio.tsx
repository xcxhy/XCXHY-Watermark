import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  X,
  ArrowLeft,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Download,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { Album, AlbumWithImages, AlbumImage } from '@/types';
import { portfolioApi, type UploadResult } from '@/api/portfolio';
import { useToast } from '@/components/Toast';
import { useAuthStore } from '@/store/authStore';
import { useSearchParams } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001';

type ViewMode = 'albums' | 'album-detail';

export default function Portfolio() {
  const [viewMode, setViewMode] = useState<ViewMode>('albums');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [currentAlbum, setCurrentAlbum] = useState<AlbumWithImages | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [detailIndex, setDetailIndex] = useState(0); // 详情视图当前图片索引
  const { toast, confirm } = useToast();
  const isAdmin = useAuthStore(s => s.isAdmin());
  const [searchParams] = useSearchParams();

  const loadAlbums = useCallback(async () => {
    setLoading(true);
    try {
      const data = await portfolioApi.getAlbums();
      setAlbums(data);
    } catch (err) {
      console.error('Failed to load albums:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAlbumDetail = useCallback(async (albumId: string) => {
    setLoading(true);
    try {
      const data = await portfolioApi.getAlbum(albumId);
      setCurrentAlbum(data);
    } catch (err) {
      console.error('Failed to load album:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlbums();
  }, [loadAlbums]);

  // 通过 URL 参数直接打开指定画册
  useEffect(() => {
    const albumId = searchParams.get('album');
    if (albumId && albums.length > 0) {
      const album = albums.find(a => a.id === albumId);
      if (album) handleOpenAlbum(album);
    }
  }, [albums, searchParams]);

  const handleCreateAlbum = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const nameInput = form.elements.namedItem('name') as HTMLInputElement;
    const descInput = form.elements.namedItem('description') as HTMLInputElement;
    const name = nameInput.value.trim();
    if (!name) return;
    try {
      await portfolioApi.createAlbum({ name, description: descInput.value.trim() });
      setShowCreateDialog(false);
      await loadAlbums();
    } catch (err) {
      console.error('Failed to create album:', err);
      toast('创建画册失败，请重试', 'error');
    }
  };

  const handleDeleteAlbum = async (album: Album) => {
    if (!(await confirm(`确定要删除画册「${album.name}」吗？\n画册中的所有图片也将被删除。`))) return;
    try {
      await portfolioApi.deleteAlbum(album.id);
      await loadAlbums();
    } catch (err) {
      console.error('Failed to delete album:', err);
      toast('删除画册失败，请重试', 'error');
    }
  };

  const handleOpenAlbum = async (album: Album) => {
    setViewMode('album-detail');
    setDetailIndex(0);
    window.history.replaceState({}, '', `/portfolio?album=${album.id}`);
    await loadAlbumDetail(album.id);
  };

  const handleBackToAlbums = () => {
    setViewMode('albums');
    setCurrentAlbum(null);
    window.history.replaceState({}, '', '/portfolio');
    loadAlbums();
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !currentAlbum) return;
    const fileArray = Array.from(files);
    setUploading(true);
    setUploadProgress(`正在上传 ${fileArray.length} 张图片...`);
    try {
      const result: UploadResult = await portfolioApi.uploadImages(currentAlbum.id, fileArray);
      if (result.failedCount > 0) {
        const failedNames = result.failed.map(f => f.filename).join(', ');
        toast(`部分图片上传失败：${failedNames}`, 'error');
      }
      setUploadProgress('');
      await loadAlbumDetail(currentAlbum.id);
    } catch (err) {
      console.error('Upload failed:', err);
      toast('上传失败，请检查七牛云配置', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteImage = async (image: AlbumImage) => {
    if (!currentAlbum) return;
    if (!(await confirm(`确定要删除图片「${image.filename}」吗？`))) return;
    try {
      await portfolioApi.deleteImage(image.id, currentAlbum.id);
      await loadAlbumDetail(currentAlbum.id);
    } catch (err) {
      console.error('Failed to delete image:', err);
      toast('删除图片失败，请重试', 'error');
    }
  };

  // 详情视图中的图片导航
  const detailNext = () => {
    if (!currentAlbum?.images.length) return;
    setDetailIndex((prev) => (prev + 1) % currentAlbum.images.length);
  };
  const detailPrev = () => {
    if (!currentAlbum?.images.length) return;
    setDetailIndex((prev) => (prev === 0 ? currentAlbum.images.length - 1 : prev - 1));
  };

  // 键盘导航（详情视图）
  useEffect(() => {
    if (viewMode !== 'album-detail' || !currentAlbum?.images.length) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') detailNext();
      if (e.key === 'ArrowLeft') detailPrev();
      if (e.key === 'Escape') handleBackToAlbums();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode, currentAlbum, detailIndex]);

  // ==================== Album List View ====================
  if (viewMode === 'albums') {
    return (
      <div className="min-h-screen bg-[#000]">
        <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-sm border-b border-white/5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center justify-between">
              <a href="/">
                <img src={`${API_BASE}/uploads/hero/logo.svg`} alt="LOGO" className="w-8 h-8" />
              </a>
              <a href="/" className="text-white/60 hover:text-white text-sm transition-colors">
                返回主页
              </a>
            </div>
          </div>
        </header>

        <div className="pt-24 pb-16 px-4 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-3xl font-bold text-white tracking-tight">作品集</h1>
                <p className="text-white/30 mt-1 text-sm font-light">
                  {albums.length > 0 ? `${albums.length} 个画册` : '创建画册，开始整理你的作品'}
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => setShowCreateDialog(true)}
                  className="p-2.5 bg-white/10 text-white rounded-lg hover:bg-white/15 transition-colors"
                  title="新建画册"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-32">
                <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
              </div>
            ) : albums.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-32 text-center">
                <div className="w-20 h-20 bg-white/5 rounded-2xl flex items-center justify-center mb-4">
                  <FolderOpen className="w-10 h-10 text-white/20" />
                </div>
                <p className="text-white/40 text-lg font-light mb-2">还没有画册</p>
                {isAdmin ? (
                <>
                  <p className="text-white/20 text-sm font-light mb-6">点击「新建画册」开始创建你的第一个作品集</p>
                  <button
                    onClick={() => setShowCreateDialog(true)}
                    className="flex items-center space-x-2 px-5 py-2.5 bg-white/10 text-white rounded-lg hover:bg-white/15 transition-colors text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>创建第一个画册</span>
                  </button>
                </>
              ) : (
                <p className="text-white/20 text-sm font-light">暂无作品</p>
              )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-4xl mx-auto">
                {albums.map((album) => (
                  <div
                    key={album.id}
                    className="group flex items-center overflow-hidden border border-white/5 hover:border-white/10 transition-all duration-300 cursor-pointer"
                    onClick={() => handleOpenAlbum(album)}
                    role="button"
                    tabIndex={0}
                  >
                    {/* 封面图 - 左侧 */}
                    <div className="w-2/3 h-48 sm:h-56 flex-shrink-0 bg-white/5 flex items-center justify-center overflow-hidden">
                      {album.coverImage ? (
                        <img src={album.coverImage} alt={album.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-white/10" />
                      )}
                    </div>
                    {/* 名称和描述 - 右侧 */}
                    <div className="flex-1 min-w-0 px-4 py-4 flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-white font-medium truncate text-sm sm:text-base">{album.name}</h3>
                        {album.description && <p className="text-white/20 text-xs mt-0.5 truncate">{album.description}</p>}
                        <p className="text-white/30 text-xs mt-1">{album.imageCount} 张图片</p>
<p className="text-white/10 text-[10px]">{formatDate(album.createdAt)}</p>
                      </div>
                      {isAdmin && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleDeleteAlbum(album); }}
                          className="p-1.5 text-white/20 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-all opacity-0 group-hover:opacity-100 flex-shrink-0 ml-2"
                          title="删除画册"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {showCreateDialog && (
          <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowCreateDialog(false)}>
            <div className="bg-[#111] border border-white/10 rounded-2xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-white text-lg font-semibold">新建画册</h2>
                <button onClick={() => setShowCreateDialog(false)} className="p-1 text-white/40 hover:text-white transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleCreateAlbum} className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-white/60 text-sm mb-1.5">画册名称 <span className="text-red-400">*</span></label>
                  <input id="name" name="name" type="text" required placeholder="例如：2024 作品精选" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-white placeholder-white/20 text-sm focus:outline-none focus:border-white/30 transition-colors" autoFocus />
                </div>
                <div>
                  <label htmlFor="description" className="block text-white/60 text-sm mb-1.5">描述 <span className="text-white/20">（可选）</span></label>
                  <textarea id="description" name="description" rows={3} placeholder="简单描述这个画册..." className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2.5 text-white placeholder-white/20 text-sm focus:outline-none focus:border-white/30 transition-colors resize-none" />
                </div>
                <div className="flex items-center justify-end space-x-3 pt-2">
                  <button type="button" onClick={() => setShowCreateDialog(false)} className="px-4 py-2 text-white/60 hover:text-white text-sm transition-colors">取消</button>
                  <button type="submit" className="px-4 py-2 bg-white text-black rounded-lg hover:bg-white/90 transition-colors text-sm font-medium">创建画册</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== Album Detail View ====================
  return (
    <div className="h-screen bg-[#000] flex flex-col overflow-hidden">
      {/* Top bar: 返回 + 画册名称居中 + 上传按钮 */}
      <div className="relative flex items-center justify-between px-4 py-4 bg-black/90 backdrop-blur-sm border-b border-white/5 flex-shrink-0 z-10">
        {/* 左侧返回 */}
        <button onClick={handleBackToAlbums} className="p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors" title="返回作品集">
          <ArrowLeft className="w-4 h-4" />
        </button>

        {/* 中间：画册名称 + 计数 */}
        <div className="absolute left-1/2 -translate-x-1/2 text-center">
          <h1 className="text-white font-semibold text-base tracking-wide">
            {currentAlbum?.name || '加载中...'}
          </h1>
          {currentAlbum && currentAlbum.images.length > 0 && (
            <p className="text-white/30 text-xs">{detailIndex + 1} / {currentAlbum.images.length}</p>
          )}
        </div>

        {/* 右侧按钮组 */}
        {isAdmin && (
          <div className="flex items-center space-x-2">
            <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleUploadImages} />
            <button onClick={() => fileInputRef.current?.click()} disabled={uploading} className="p-2 bg-white/10 text-white rounded-lg hover:bg-white/15 transition-colors disabled:opacity-50" title="上传图片">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>

      {uploadProgress && (
        <div className="flex-shrink-0 bg-blue-500/20 border-b border-blue-500/30 px-4 py-1.5 text-center z-10">
          <p className="text-blue-300 text-xs flex items-center justify-center space-x-2">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>{uploadProgress}</span>
          </p>
        </div>
      )}

      {/* 主图片区域 - 占满剩余空间 */}
      <div className="flex-1 relative flex items-center justify-center bg-[#000]">
        {loading ? (
          <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
        ) : !currentAlbum || currentAlbum.images.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-4">
            <div className="w-20 h-20 bg-white/5 rounded-2xl flex items-center justify-center mb-4">
              <ImageIcon className="w-10 h-10 text-white/20" />
            </div>
            <p className="text-white/40 text-lg font-light mb-2">画册是空的</p>
            {isAdmin ? (
              <>
                <p className="text-white/20 text-sm font-light mb-6">上传图片到七牛云，开始展示你的作品</p>
                <button onClick={() => fileInputRef.current?.click()} className="flex items-center space-x-2 px-5 py-2.5 bg-white/10 text-white rounded-lg hover:bg-white/15 transition-colors text-sm">
                  <Upload className="w-4 h-4" /><span>上传图片</span>
                </button>
              </>
            ) : (
              <p className="text-white/20 text-sm font-light">暂无图片</p>
            )}
          </div>
        ) : (
          <>
            {/* 当前图片 */}
            <div className="absolute inset-0 flex items-center justify-center p-8 sm:p-16 md:p-24">
              <img
                src={currentAlbum.images[detailIndex]?.url}
                alt={currentAlbum.images[detailIndex]?.filename}
                className="max-w-full max-h-full object-contain select-none"
              />
            </div>

            {/* 左侧箭头 */}
            {currentAlbum.images.length > 1 && (
              <button
                onClick={detailPrev}
                className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-2 sm:p-3 text-white/40 hover:text-white hover:bg-white/10 rounded-full transition-all z-10"
              >
                <ChevronLeft className="w-6 h-6 sm:w-8 sm:h-8" />
              </button>
            )}

            {/* 右侧箭头 */}
            {currentAlbum.images.length > 1 && (
              <button
                onClick={detailNext}
                className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-2 sm:p-3 text-white/40 hover:text-white hover:bg-white/10 rounded-full transition-all z-10"
              >
                <ChevronRight className="w-6 h-6 sm:w-8 sm:h-8" />
              </button>
            )}

            {/* 底部操作栏 - 仅 admin */}
            {isAdmin && (
              <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center space-x-4">
                <a
                  href={currentAlbum.images[detailIndex]?.url}
                  download={currentAlbum.images[detailIndex]?.filename}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 text-white/30 hover:text-white hover:bg-white/10 rounded-full transition-all"
                  title="下载原图"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  onClick={async () => {
                    if (await confirm(`确定要删除图片「${currentAlbum.images[detailIndex]?.filename}」吗？`)) {
                      handleDeleteImage(currentAlbum.images[detailIndex]);
                      if (detailIndex >= currentAlbum.images.length - 1 && detailIndex > 0) {
                        setDetailIndex(detailIndex - 1);
                      }
                    }
                  }}
                  className="p-2 text-white/30 hover:text-red-400 hover:bg-red-400/10 rounded-full transition-all"
                  title="删除图片"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 缩略图指示器 */}
            {currentAlbum.images.length > 1 && (
              <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex items-center space-x-1.5">
                {currentAlbum.images.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setDetailIndex(i)}
                    className={`w-1.5 h-1.5 rounded-full transition-all ${
                      i === detailIndex ? 'bg-white w-4' : 'bg-white/30 hover:bg-white/50'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return '今天';
  if (days === 1) return '昨天';
  if (days < 7) return `${days} 天前`;
  if (days < 30) return `${Math.floor(days / 7)} 周前`;
  if (days < 365) return `${Math.floor(days / 30)} 个月前`;
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
}
