import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Heart, Eye, Lock, Globe, Trash2, Settings2, Download, Check } from 'lucide-react';
import type { Template } from '@/types';
import { templateApi } from '@/api/template';
import { useAuthStore } from '@/store/authStore';
import { useToast } from '@/components/Toast';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5001';

type ActiveTab = 'personal' | 'public';

function TemplateThumbnail({ template }: { template: Template }) {
  const src = template.previewImage || template.thumbnail;
  if (!src) {
    return <div className="flex h-[150px] items-center justify-center text-gray-400">无预览</div>;
  }

  return (
    <img
      src={src}
      alt={template.name}
      className="block w-full"
      style={{ height: 'auto' }}
    />
  );
}

export default function Templates() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const { toast } = useToast();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [personalTemplates, setPersonalTemplates] = useState<Template[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>(isAuthenticated ? 'personal' : 'public');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTemplates();
  }, [activeTab]);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const publicData = await templateApi.getPublicTemplates();
      if (activeTab === 'personal') {
        const personalData = await templateApi.getPersonalTemplates();
        setPersonalTemplates(personalData);
        setTemplates(personalData);
      } else {
        setTemplates(publicData);
      }
    } catch (error) {
      console.error('Failed to load templates:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTemplate = async (id: string, name: string) => {
    if (!confirm(`确定要删除模板 "${name}" 吗？此操作不可恢复。`)) return;
    try {
      await templateApi.deleteTemplate(id);
      setTemplates(templates.filter(t => t.id !== id));
      setPersonalTemplates(prev => prev.filter(t => t.id !== id));
      toast('模板删除成功', 'success');
    } catch (error) {
      console.error('删除模板失败:', error);
      toast('删除模板失败，请重试', 'error');
    }
  };

  const handleTogglePublish = async (template: Template) => {
    try {
      if (template.isPublic) {
        await templateApi.unpublishTemplate(template.id);
        setTemplates(templates.map(t => t.id === template.id ? { ...t, isPublic: false } : t));
        setPersonalTemplates(prev => prev.map(t => t.id === template.id ? { ...t, isPublic: false } : t));
      } else {
        await templateApi.publishTemplate(template.id);
        setTemplates(templates.map(t => t.id === template.id ? { ...t, isPublic: true } : t));
        setPersonalTemplates(prev => prev.map(t => t.id === template.id ? { ...t, isPublic: true } : t));
      }
    } catch (error) {
      console.error('操作失败:', error);
      toast('操作失败，请重试', 'error');
    }
  };

  const handleCloneTemplate = async (template: Template) => {
    if (!isAuthenticated) { toast('请先登录', 'info'); navigate('/login'); return; }
    try {
      const result = await templateApi.cloneTemplate(template.id);
      if (result.alreadyExisted) {
        toast(`模板 "${template.name}" 已在你的个人模板中`, 'info');
      } else {
        toast(`模板 "${template.name}" 已下载到你的个人模板`, 'success');
      }
      const personalData = await templateApi.getPersonalTemplates();
      setPersonalTemplates(personalData);
    } catch (error) {
      console.error('下载失败:', error);
      toast('下载失败，请重试', 'error');
    }
  };

  const isDownloaded = (template: Template) => {
    return personalTemplates.some(p => p.sourceId === template.id);
  };

  const filteredTemplates = templates
    .filter((t) => {
      if (searchQuery) {
        return t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.description?.toLowerCase().includes(searchQuery.toLowerCase());
      }
      return true;
    });

  const tabLabels: Record<ActiveTab, string> = {
    personal: '我的模板',
    public: '公开模板',
  };

  return (
    <div className="min-h-screen bg-[#000]">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-sm border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <a href="/">
              <img src={`${API_BASE}/uploads/hero/logo.svg`} alt="LOGO" className="w-8 h-8" />
            </a>
            <Link to="/" className="text-white/60 hover:text-white text-sm transition-colors">
              返回主页
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="pt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Search and Filters */}
        <div className="mb-8 space-y-4">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-semibold text-white tracking-tight whitespace-nowrap">我的模板</h1>
            <div className="relative flex-1 max-w-xl">
              <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-white/30" />
              <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索模板..."
              className="w-full pl-10 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
            />
            </div>
          </div>

          {/* Tab buttons */}
          <div className="flex space-x-1 bg-white/5 rounded-lg p-1 w-fit">
            {(isAuthenticated ? ['personal', 'public'] : ['public']).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as ActiveTab)}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${
                  activeTab === tab
                    ? 'bg-white/10 text-white shadow-sm'
                    : 'text-white/40 hover:text-white/60'
                }`}
              >
                {tabLabels[tab as ActiveTab]}
              </button>
            ))}
          </div>
        </div>

        {/* Templates Grid */}
        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-white/30"></div>
            <p className="mt-3 text-sm text-white/40">加载中...</p>
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Eye className="w-7 h-7 text-white/20" />
            </div>
            <p className="text-white/40 text-sm">
              {activeTab === 'personal' ? '暂无个人模板，在编辑器中保存模板即可' : '暂无公开模板'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start">
            {filteredTemplates.map((template) => {
              const downloaded = isDownloaded(template);

              return (
                <div
                  key={template.id}
                  className="bg-white/5 rounded-xl border border-white/10 hover:border-white/15 hover:bg-white/10 transition-all duration-300 overflow-hidden"
                >
                  {/* Thumbnail */}
                  <div className="relative bg-black">
                    <TemplateThumbnail template={template} />

                    {/* Badge */}
                    <div className="absolute top-2.5 right-2.5">
                      {activeTab === 'personal' ? (
                        <div className="flex items-center bg-black/60 text-white px-2 py-1 rounded-md text-[10px] font-medium">
                          <Lock className="w-3 h-3 mr-1" />
                          私有
                        </div>
                      ) : template.isPublic ? (
                        <div className="flex items-center bg-emerald-500/90 text-white px-2 py-1 rounded-md text-[10px] font-medium">
                          <Globe className="w-3 h-3 mr-1" />
                          公开
                        </div>
                      ) : (
                        <div className="flex items-center bg-black/60 text-white px-2 py-1 rounded-md text-[10px] font-medium">
                          <Lock className="w-3 h-3 mr-1" />
                          私有
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Info */}
                  <div className="p-4">
                    <h3 className="font-medium text-white mb-1 truncate text-sm">
                      {template.name}
                    </h3>
                    {template.description && (
                      <p className="text-xs text-white/30 mb-3 line-clamp-2">
                        {template.description}
                      </p>
                    )}

                    {/* Stats */}
                    <div className="flex items-center justify-between text-xs text-white/30 mb-3">
                      {activeTab === 'public' ? (
                        <div className="flex items-center">
                          <Download className="w-3.5 h-3.5 mr-1" />
                          {template.downloadCount || 0}
                        </div>
                      ) : (
                        <div className="flex items-center">
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          {template.usageCount}
                        </div>
                      )}
                      <div className="flex items-center">
                        <Heart className="w-3.5 h-3.5 mr-1" />
                        {template.likeCount}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex space-x-2">
                      {activeTab === 'personal' ? (
                        <>
                          <button
                            onClick={() => navigate(`/template-apply/${template.id}`)}
                            className="flex-1 px-3 py-2 text-xs font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 transition-colors"
                          >
                            使用模板
                          </button>
                          <button
                            onClick={() => navigate(`/editor?from-template=${template.id}`)}
                            className="px-2.5 py-2 text-xs font-medium text-white/60 bg-white/10 rounded-lg hover:bg-white/15 transition-colors"
                            title="调整模板"
                          >
                            <Settings2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : downloaded ? (
                        <div className="flex-1 px-3 py-2 text-xs font-medium text-center text-emerald-400 bg-emerald-900/30 rounded-lg flex items-center justify-center">
                          <Check className="w-3.5 h-3.5 mr-1" />
                          已下载
                        </div>
                      ) : isAuthenticated ? (
                        <button
                          onClick={() => handleCloneTemplate(template)}
                          className="flex-1 px-3 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 inline mr-1" />
                          下载
                        </button>
                      ) : (
                        <button
                          onClick={() => { toast('请先登录后再下载模板', 'info'); navigate('/login'); }}
                          className="flex-1 px-3 py-2 text-xs font-medium text-white/40 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors flex items-center justify-center"
                        >
                          <Lock className="w-3.5 h-3.5 mr-1" />
                          登录后使用
                        </button>
                      )}
                    </div>

                    {/* Extra actions for personal tab */}
                    {activeTab === 'personal' && (
                      <div className="mt-2.5 flex space-x-2">
                        <button
                          onClick={() => handleTogglePublish(template)}
                          className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            template.isPublic
                              ? 'text-orange-400 border-orange-400/30 hover:bg-orange-900/30'
                              : 'text-emerald-400 border-emerald-400/30 hover:bg-emerald-900/30'
                          }`}
                          title={template.isPublic ? '取消公开' : '发布到公开库'}
                        >
                          {template.isPublic ? '取消发布' : '发布'}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTemplate(template.id, template.name);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-red-400 bg-red-900/30 rounded-lg hover:bg-red-900/50 transition-colors"
                          title="删除模板"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
