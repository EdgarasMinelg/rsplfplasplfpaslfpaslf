// src/pages/account/AccountPage.tsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User as UserIcon, Lock, LogOut, Shield, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../lib/auth/AuthContext';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import type { Database } from '../../lib/database.types';

type UserData = Database['public']['Tables']['users']['Row'];

interface AccountPageProps {
  role: 'manager' | 'operative';
}

/* -----------------------------
   Theme & Utilities (match UsersList / ManagerHome)
----------------------------- */
const STYLE_ID = 'account-page-animations';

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

  return [theme, setTheme] as const;
};

/* -----------------------------
   Page
----------------------------- */
export function AccountPage({ role }: AccountPageProps) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [theme] = useThemeSync();
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  // Form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // User data state
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Palette (match UsersList)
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

  /* Mount animations CSS once (match UsersList) */
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.innerHTML = `
      @keyframes account-intro {
        0% { opacity: 0; transform: translate3d(0, 64px, 0) scale(0.98); filter: blur(12px); }
        60% { filter: blur(0); }
        100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
      }
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  /* Reveal on view (match UsersList) */
  useEffect(() => {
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

  useEffect(() => {
    fetchUserData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchUserData = async () => {
    try {
      if (!user?.id) return;

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      setUserData(data);
    } catch (err) {
      console.error('Error fetching user data:', err);
      toast.error('Failed to load user data');
    } finally {
      setLoading(false);
    }
  };

  const validatePasswordChange = () => {
    if (!currentPassword) {
      toast.error('Current password is required');
      return false;
    }
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return false;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return false;
    }
    return true;
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validatePasswordChange()) return;

    try {
      setIsSubmitting(true);

      // Verify current password
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email || '',
        password: currentPassword,
      });
      if (signInError) {
        toast.error('Current password is incorrect');
        return;
      }

      // Update to new password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) throw updateError;

      // Clear form
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      toast.success('Password updated successfully');
    } catch (err) {
      console.error('Error updating password:', err);
      toast.error('Failed to update password');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
      toast.error('Failed to log out');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading account...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[account-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        {/* Page Header (matching style) */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}
                >
                  <Shield className="h-4 w-4" />
                  Account
                </span>
              </div>
              <h1 className="text-2xl font-bold">Account Settings</h1>
            </div>
            <div className="hidden md:flex items-center gap-2 text-xs">
              <Calendar className={`h-4 w-4 ${palette.subtle}`} />
              <span className={palette.subtle}>
                {new Date().toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: '2-digit',
                })}
              </span>
            </div>
          </div>
        </header>

        {/* Info + Password grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* User Information Card */}
          <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card} lg:col-span-1`}>
            <div className="flex items-center space-x-3 mb-4">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <UserIcon className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-semibold">User Information</h2>
            </div>

            <div className="space-y-4">
              <div className={`rounded-xl p-4 border ${palette.border} ${palette.card}`}>
                <p className={`text-sm ${palette.subtle}`}>Name &amp; Role</p>
                <p className="font-medium mt-1">
                  {(userData?.name || 'N/A')}{' '}
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full border ${palette.border}`}>
                    {(userData?.role || role || 'operative')
                      .toString()
                      .replace(/^\w/, (c) => c.toUpperCase())}
                  </span>
                </p>
              </div>

              <div className={`rounded-xl p-4 border ${palette.border} ${palette.card}`}>
                <p className={`text-sm ${palette.subtle}`}>Email Address</p>
                <p className="font-medium mt-1">{userData?.email}</p>
              </div>

              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full md:w-auto"
                  onClick={handleLogout}
                  leftIcon={<LogOut size={18} />}
                >
                  Log Out
                </Button>
              </div>
            </div>
          </div>

          {/* Change Password Card */}
          <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card} lg:col-span-2`}>
            <div className="flex items-center space-x-3 mb-4">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-semibold">Change Password</h2>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-4">
              {/* Current Password */}
              <div className="space-y-2">
                <label htmlFor="currentPassword" className="block text-sm font-medium">
                  Current Password <span className="text-red-400">*</span>
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  disabled={isSubmitting}
                  className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
                  placeholder="Enter current password"
                />
              </div>

              {/* New Password */}
              <div className="space-y-2">
                <label htmlFor="newPassword" className="block text-sm font-medium">
                  New Password <span className="text-red-400">*</span>
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  disabled={isSubmitting}
                  minLength={6}
                  className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
                  placeholder="At least 6 characters"
                />
              </div>

              {/* Confirm New Password */}
              <div className="space-y-2">
                <label htmlFor="confirmPassword" className="block text-sm font-medium">
                  Confirm New Password <span className="text-red-400">*</span>
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  disabled={isSubmitting}
                  minLength={6}
                  className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
                  placeholder="Re-enter new password"
                />
              </div>

              <div className="pt-2">
                <Button type="submit" variant="primary" className="w-full sm:w-auto" disabled={isSubmitting}>
                  {isSubmitting ? 'Updating Password...' : 'Change Password'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}

export default AccountPage;
