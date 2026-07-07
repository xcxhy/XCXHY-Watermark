import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Users, Image, Settings, Trash2, UserPlus } from 'lucide-react';
import { adminApi } from '@/api/auth';
import { templateApi } from '@/api/template';
import { useAuthStore } from '@/store/authStore';
import { useToast } from '@/components/Toast';
import type { Template } from '@/types';

type Tab = 'users' | 'templates' | 'settings';

interface SafeUser {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'regular';
  createdAt: string;
  updatedAt: string;
}

export default function Admin() {
  const user = useAuthStore(s => s.user);
  const { toast, confirm } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetTarget, setResetTarget] = useState<{ id: string; name: string } | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersRes, templatesRes] = await Promise.all([
        adminApi.getUsers(),
        templateApi.getAllTemplates(),
      ]);
      setUsers(usersRes.data);
      setTemplates(templatesRes);
    } catch (error) {
      console.error('Failed to load admin data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async () => {
    if (!newUsername || !newEmail || !newPassword) {
      toast('请填写所有字段', 'error');
      return;
    }
    try {
      await adminApi.createUser({ username: newUsername, email: newEmail, password: newPassword });
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setShowCreateUser(false);
      loadData();
    } catch (err: any) {
      toast(err.response?.data?.error || '创建失败', 'error');
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!(await confirm(`确定删除用户 "${name}" 吗？`))) return;
    try {
      await adminApi.deleteUser(id);
      setUsers(users.filter(u => u.id !== id));
    } catch (err: any) {
      toast(err.response?.data?.error || '删除失败', 'error');
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !resetPassword || resetPassword.length < 6) {
      toast('密码至少 6 个字符', 'error');
      return;
    }
    try {
      await adminApi.resetPassword(resetTarget.id, resetPassword);
      setResetTarget(null);
      setResetPassword('');
      toast('密码已重置', 'success');
    } catch (err: any) {
      toast('重置失败', 'error');
    }
  };

  const handleDeleteTemplate = async (id: string, name: string) => {
    if (!(await confirm(`确定删除模板 "${name}" 吗？`))) return;
    try {
      await adminApi.deleteTemplate(id);
      setTemplates(templates.filter(t => t.id !== id));
    } catch (err: any) {
      toast('删除失败', 'error');
    }
  };

  const tabConfig: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'users', label: '用户管理', icon: <Users className="w-4 h-4" /> },
    { key: 'templates', label: '模板管理', icon: <Image className="w-4 h-4" /> },
    { key: 'settings', label: '系统设置', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#000]">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-black/90 backdrop-blur-sm border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-semibold text-white tracking-tight">管理面板</h1>
            <div className="flex items-center gap-4">
              <Link to="/" className="text-white/60 hover:text-white text-sm transition-colors">
                返回主页
              </Link>
              <span className="text-sm text-white/50">{user?.username}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="pt-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex space-x-1 bg-white/5 rounded-lg p-1 w-fit mb-6">
          {tabConfig.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-all ${
                activeTab === tab.key
                  ? 'bg-white/10 text-white shadow-sm'
                  : 'text-white/40 hover:text-white/60'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-20">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-white/30"></div>
            <p className="mt-3 text-sm text-white/40">加载中...</p>
          </div>
        ) : (
          <>
            {/* 用户管理 */}
            {activeTab === 'users' && (
              <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 flex justify-between items-center">
                  <h2 className="font-medium text-white">用户列表 ({users.length})</h2>
                  <button
                    onClick={() => setShowCreateUser(true)}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    创建用户
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/5">
                      <tr>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">用户名</th>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">邮箱</th>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">角色</th>
                        <th className="px-6 py-3 text-right text-white/40 font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {users.map(user => (
                        <tr key={user.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-6 py-3.5 font-medium text-white">{user.username}</td>
                          <td className="px-6 py-3.5 text-white/40">{user.email}</td>
                          <td className="px-6 py-3.5">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-md text-xs font-medium ${
                              user.role === 'admin' ? 'bg-purple-900/30 text-purple-300' : 'bg-white/5 text-white/40'
                            }`}>
                              {user.role === 'admin' ? '管理员' : '普通用户'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 text-right space-x-3">
                            <button
                              onClick={() => setResetTarget({ id: user.id, name: user.username })}
                              className="text-sm text-white/50 hover:text-white/70 transition-colors"
                            >
                              重置密码
                            </button>
                            {user.role !== 'admin' && (
                              <button
                                onClick={() => handleDeleteUser(user.id, user.username)}
                                className="text-sm text-red-400 hover:text-red-300 transition-colors"
                              >
                                删除
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 模板管理 */}
            {activeTab === 'templates' && (
              <div className="bg-white/5 rounded-xl border border-white/10 overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10">
                  <h2 className="font-medium text-white">全部模板 ({templates.length})</h2>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/5">
                      <tr>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">名称</th>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">状态</th>
                        <th className="px-6 py-3 text-left text-white/40 font-medium">使用次数</th>
                        <th className="px-6 py-3 text-right text-white/40 font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {templates.map(t => (
                        <tr key={t.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-6 py-3.5 font-medium text-white">{t.name}</td>
                          <td className="px-6 py-3.5">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-md text-xs font-medium ${
                              t.isPublic ? 'bg-emerald-900/30 text-emerald-300' : 'bg-white/5 text-white/40'
                            }`}>
                              {t.isPublic ? '公开' : '私有'}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 text-white/40">{t.usageCount}</td>
                          <td className="px-6 py-3.5 text-right">
                            <button
                              onClick={() => handleDeleteTemplate(t.id, t.name)}
                              className="text-sm text-red-400 hover:text-red-300 transition-colors inline-flex items-center gap-1 ml-auto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              删除
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 系统设置 */}
            {activeTab === 'settings' && (
              <div className="bg-white/5 rounded-xl border border-white/10 p-12 text-center">
                <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Settings className="w-7 h-7 text-white/20" />
                </div>
                <p className="text-white/40 text-sm">系统设置功能正在开发中...</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* 创建用户弹窗 */}
      {showCreateUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl shadow-xl p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-semibold mb-4 text-white">创建新用户</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">用户名</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">邮箱</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-white/60 mb-1.5">密码</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowCreateUser(false)}
                className="px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded-lg hover:bg-white/15 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreateUser}
                className="px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 transition-colors"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 重置密码弹窗 */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-[#111] border border-white/10 rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold mb-4 text-white">
              重置 "{resetTarget.name}" 的密码
            </h3>
            <div>
              <label className="block text-sm font-medium text-white/60 mb-1.5">新密码</label>
              <input
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-white/10 bg-transparent rounded-lg focus:outline-none focus:ring-1 focus:ring-white/30 focus:border-transparent text-sm text-white placeholder:text-white/30"
                placeholder="至少 6 个字符"
              />
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => { setResetTarget(null); setResetPassword(''); }}
                className="px-4 py-2 text-sm font-medium text-white/70 bg-white/10 rounded-lg hover:bg-white/15 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleResetPassword}
                className="px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 transition-colors"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
