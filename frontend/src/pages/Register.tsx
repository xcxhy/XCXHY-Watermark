import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5001';

type RegMethod = 'email' | 'phone';

export default function Register() {
  const navigate = useNavigate();
  const register = useAuthStore(s => s.register);
  const [regMethod, setRegMethod] = useState<RegMethod>('email');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('密码至少需要 6 个字符');
      return;
    }
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    if (regMethod === 'email' && !email) {
      setError('请输入邮箱');
      return;
    }
    if (regMethod === 'phone' && !phone) {
      setError('请输入手机号');
      return;
    }

    setLoading(true);
    try {
      await register(username, email || '', password, regMethod === 'phone' ? phone : undefined);
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.error || '注册失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#000] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(255,255,255,0.03)_0%,_transparent_70%)]" />

      <div className="relative z-10 max-w-md w-full">
        <div className="text-center mb-10">
          <img src={`${API_BASE}/uploads/hero/logo.svg`} alt="LOGO" className="h-16 w-auto mx-auto mb-4" />
          <p className="text-sm text-white/40 font-light">注册新账号</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-8 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* 注册方式切换 */}
          <div className="flex bg-white/5 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setRegMethod('email')}
              className={`flex-1 py-2 text-sm rounded-md transition-colors ${
                regMethod === 'email' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
              }`}
            >
              邮箱注册
            </button>
            <button
              type="button"
              onClick={() => setRegMethod('phone')}
              className={`flex-1 py-2 text-sm rounded-md transition-colors ${
                regMethod === 'phone' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
              }`}
            >
              手机号注册
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-white/60 mb-1.5">用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-transparent transition-all"
              placeholder="输入用户名"
              required
            />
          </div>

          {regMethod === 'email' ? (
            <div>
              <label className="block text-sm font-medium text-white/60 mb-1.5">邮箱</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-transparent transition-all"
                placeholder="输入邮箱"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-white/60 mb-1.5">手机号</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-transparent transition-all"
                placeholder="输入手机号"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-white/60 mb-1.5">密码</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-transparent transition-all"
              placeholder="至少 6 个字符"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-white/60 mb-1.5">确认密码</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-white/20 focus:outline-none focus:ring-2 focus:ring-white/20 focus:border-transparent transition-all"
              placeholder="再次输入密码"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-white text-black rounded-lg font-medium hover:bg-white/90 disabled:opacity-50 transition-all"
          >
            {loading ? '注册中...' : '注册'}
          </button>

          <p className="text-center text-sm text-white/40">
            已有账号？{' '}
            <Link to="/login" className="text-white/70 hover:text-white font-medium transition-colors">
              立即登录
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
