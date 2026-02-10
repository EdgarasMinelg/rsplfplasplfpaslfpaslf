// src/App.tsx
import React, { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

// Settings (shared)
import { AccountPage } from './pages/settings/AccountPage';

// Manager Dashboard (with its own nested <Routes>)
import { ManagerDashboard } from './pages/manager/ManagerDashboard';

// Operative Dashboard (with its own nested <Routes>)
import { OperativeDashboard } from './pages/operative/OperativeDashboard';

// Documents Pages (Public Access)
import { DocumentsHome } from './pages/documents/DocumentsHome';
import { CompanyPolicy } from './pages/documents/CompanyPolicy';
import { POProcesses } from './pages/documents/POProcesses';
import { Coshh } from './pages/documents/Coshh';
import { RiskAsMethodStat } from './pages/documents/RiskAsMethodStat';

// UI & Auth Helpers
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { SplashScreen } from './components/ui/SplashScreen';

/* ──────────────────────────────────────────────────────────────────────────
   Global monochrome dotted background (21st.dev style).
   We hard-lock the app to DARK MODE ONLY.
────────────────────────────────────────────────────────────────────────── */

const STYLE_ID = 'app-hero3-animations';

/** Force the document root to dark mode (no light fallback anywhere). */
const forceDarkRoot = () => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light');
  root.classList.add('dark');
  root.setAttribute('data-theme', 'dark');
  try {
    localStorage.setItem('hero-theme', 'dark');
    localStorage.setItem('bento-theme', 'dark');
  } catch {}
};

/** Return only 'dark' – remove all media/observer logic. */
const getRootTheme = () => 'dark' as const;

/** No-op sync: always 'dark'. */
const useThemeSync = () => 'dark' as const;

function AppBackground() {
  const theme = 'dark' as const; // hard-coded

  // Inject keyframes once (harmless if repeated)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.innerHTML = `
      @keyframes hero3-glow {
        0%, 100% { opacity: 0.45; transform: translate3d(0,0,0); }
        50% { opacity: 0.9; transform: translate3d(0,-8px,0); }
      }
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  // Dark palette only
  const palette = {
    color: '#040404',
    layers: [
      'radial-gradient(ellipse 80% 60% at 10% -10%, rgba(255,255,255,0.15), transparent 60%)',
      'radial-gradient(ellipse 90% 70% at 90% -20%, rgba(120,120,120,0.12), transparent 70%)',
    ],
    dots:
      'radial-gradient(circle at 25% 25%, rgba(250,250,250,0.08) 0.7px, transparent 1px), radial-gradient(circle at 75% 75%, rgba(250,250,250,0.08) 0.7px, transparent 1px)',
    glow:
      'radial-gradient(60% 50% at 50% 10%, rgba(255,255,255,0.18), transparent 70%)',
  };

  return (
    <div className="pointer-events-none fixed inset-0 -z-50">
      {/* Base gradients */}
      <div
        className="absolute inset-0 -z-30"
        style={{
          backgroundColor: palette.color,
          backgroundImage: palette.layers.join(', '),
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'cover',
        }}
      />
      {/* Dot grid */}
      <div
        className="absolute inset-0 -z-20 opacity-80"
        style={{
          backgroundImage: palette.dots,
          backgroundSize: '12px 12px',
          backgroundRepeat: 'repeat',
        }}
      />
      {/* Soft glow */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: palette.glow,
          filter: 'blur(22px)',
        }}
      />
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Debug logger to trace routes & auth state in console
────────────────────────────────────────────────────────────────────────── */
function DebugLogger() {
  const location = useLocation();
  const { user } = useAuth();
  console.log('📍 Current route:', location.pathname);
  console.log('👤 Authenticated user:', user?.id, 'role:', user?.user_metadata.role);
  return null;
}

// SmartRedirect: send logged-in user to their appropriate dashboard
function SmartRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={user.user_metadata.role === 'manager' ? '/manager' : '/operative'}
      replace
    />
  );
}

function MainApp() {
  // Lock the document to dark as soon as we mount.
  useEffect(() => {
    forceDarkRoot();
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
        {/* Global monochrome background */}
        <AppBackground />

        <DebugLogger />

        <Routes>
          {/* ───── Public / Auth ───── */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* ───── Documents Section (Public Access) ───── */}
          <Route path="/documents" element={<DocumentsHome />} />
          <Route path="/documents/company-policy" element={<CompanyPolicy />} />
          <Route path="/documents/po-processes" element={<POProcesses />} />
          <Route path="/documents/coshh" element={<Coshh />} />
          <Route path="/documents/risk-method-statements" element={<RiskAsMethodStat />} />

          {/* ───── Manager Section ───── */}
          <Route
            path="/manager/*"
            element={
              <ProtectedRoute role="manager">
                <ManagerDashboard />
              </ProtectedRoute>
            }
          />

          {/* ───── Operative Section ───── */}
          <Route
            path="/operative/*"
            element={
              <ProtectedRoute role="operative">
                <OperativeDashboard />
              </ProtectedRoute>
            }
          />

          {/* ───── Root & Fallback ───── */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<SmartRedirect />} />
        </Routes>

        <Toaster position="top-right" />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  // Ensure dark even during splash
  useEffect(() => {
    forceDarkRoot();
  }, []);
  return showSplash ? (
    <SplashScreen onComplete={() => setShowSplash(false)} />
  ) : (
    <MainApp />
  );
}
