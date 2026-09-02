const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5001';

export default function About() {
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

      <div className="pt-20 min-h-screen flex items-center justify-center">
        <div className="text-center px-4 max-w-xl">
          <h1 className="text-4xl font-bold text-white/80 mb-4 tracking-tight">简介</h1>
          <p className="text-white/30 font-light">内容即将上线...</p>
        </div>
      </div>
    </div>
  );
}
