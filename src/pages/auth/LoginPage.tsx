// src/pages/auth/LoginPage.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Mail, Shield } from 'lucide-react';
import { useAuth } from '../../lib/auth/AuthContext';
import { Button } from '../../components/ui/Button';
import logoImage from '/src/assets/images/rslogomainapp.png';

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const STYLE_ID = 'login-animations';

const getRootTheme = () => {
  if (typeof document === 'undefined') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.getAttribute('data-theme') === 'dark' || (root as any).dataset?.theme === 'dark') return 'dark';
  if (root.classList.contains('light')) return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

const useThemeSync = () => {
  const [theme, setTheme] = useState(() => getRootTheme());

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const sync = () => {
      const next = getRootTheme();
      setTheme((prev) => (prev === next ? prev : next));
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onMedia = () => sync();
    media?.addEventListener('change', onMedia);

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hero-theme' || event.key === 'bento-theme') sync();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }

    return () => {
      observer.disconnect();
      media?.removeEventListener('change', onMedia);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
    };
  }, []);

  return [theme] as const;
};

/* -----------------------------
   Form Input (styled like UsersList)
----------------------------- */
function LabeledInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  icon,
  required = false,
  disabled = false,
  palette,
  id,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  palette: any;
  id: string;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <div className="relative">
        {icon && <div className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`}>{icon}</div>}
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={`w-full ${icon ? 'pl-10' : 'pl-4'} pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
        />
      </div>
    </div>
  );
}

/* -----------------------------
   Login Page
----------------------------- */
export function LoginPage() {
  const [theme] = useThemeSync();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const { login } = useAuth();

  // Reveal-on-view animation like UsersList
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') {
      setVisible(true);
      return;
    }
    if (document.getElementById(STYLE_ID)) {
      // already mounted elsewhere on app; OK
    } else {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.innerHTML = `
        @keyframes hero3-intro {
          0% { opacity: 0; transform: translate3d(0, 64px, 0) scale(0.98); filter: blur(12px); }
          60% { filter: blur(0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
        }
      `;
      document.head.appendChild(style);
    }
    if (!sectionRef.current || typeof window === 'undefined') {
      setVisible(true);
      return;
    }
    const node = sectionRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const palette = useMemo(
    () =>
      theme === 'dark'
        ? {
            text: 'text-white',
            subtle: 'text-white/60',
            border: 'border-white/12',
            card: 'bg-white/6',
            accent: 'bg-white/12',
            glow: 'rgba(255,255,255,0.14)',
          }
        : {
            text: 'text-neutral-950',
            subtle: 'text-neutral-600',
            border: 'border-neutral-200/80',
            card: 'bg-neutral-100/80',
            accent: 'bg-neutral-100',
            glow: 'rgba(17,17,17,0.08)',
          },
    [theme]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage('');
    try {
      await login(email, password);
    } catch (error) {
      console.error('Auth error:', error);
      setMessage(error instanceof Error ? error.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      {/* Centered section with same animation feel */}
      <section
        ref={sectionRef}
        className={`flex min-h-screen w-full items-center justify-center px-6 py-12 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        <div className="w-full max-w-md">
          {/* Header badge (matches RSC deck style) */}
          <div className={`rounded-3xl p-6 mb-6 transition ${palette.card}`}>
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                <Shield className="h-4 w-4" />
                Access
              </span>
            </div>
          </div>

          {/* Card */}
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-center space-x-3 mb-6">
              <img src={logoImage} alt="RSC App" className="h-12 w-12 rounded-xl" />
              <h1 className="text-2xl font-bold">RSC App</h1>
            </div>

            {message && (
              <div className="bg-red-500/10 text-red-400 p-3 rounded-lg text-sm border border-red-500/30 mb-4">
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <LabeledInput
                id="email"
                label="Email"
                type="email"
                value={email}
                onChange={setEmail}
                placeholder="Enter your email"
                required
                disabled={isLoading}
                icon={<Mail className="h-5 w-5" />}
                palette={palette}
              />

              <LabeledInput
                id="password"
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
                placeholder="Enter your password"
                required
                disabled={isLoading}
                icon={<Lock className="h-5 w-5" />}
                palette={palette}
              />

              {/* No "Forgot password?" per request */}

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isLoading={isLoading}
              >
                {isLoading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}

export default LoginPage;
