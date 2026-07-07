import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { ToastProvider } from '@/components/Toast';
import Home from './pages/Home';
import Editor from './pages/Editor';
import Templates from './pages/Templates';
import TemplateApply from './pages/TemplateApply';
import Login from './pages/Login';
import Register from './pages/Register';
import Admin from './pages/Admin';
import Copywriting from './pages/Copywriting';
import Portfolio from './pages/Portfolio';
import About from './pages/About';

// Admin 专属保护路由
function AdminRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const isAdmin = useAuthStore(s => s.isAdmin());
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function App() {
  const initializeAuth = useAuthStore(s => s.initialize);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  return (
    <ToastProvider>
      <Router>
        <div className="min-h-screen bg-gray-50">
        <Routes>
          {/* 公开路由 */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* 所有功能页公开访问，内部自行判断登录状态 */}
          <Route path="/" element={<Home />} />
          <Route path="/editor" element={<Editor />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/template-apply/:templateId" element={<TemplateApply />} />
          <Route path="/copywriting" element={<Copywriting />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/about" element={<About />} />

          {/* Admin 专属保护 */}
          <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
        </Routes>
      </div>
    </Router>
    </ToastProvider>
  );
}

export default App;
