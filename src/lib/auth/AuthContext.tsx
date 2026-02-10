import React, { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { supabase, signIn, signOut } from '../supabase';
import type { User } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: Error | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // 1) Initialize session from storage
    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (session?.user) {
          setUser(session.user);
          // Only navigate if you're on /login
          if (window.location.pathname === '/login') {
            const role = session.user.user_metadata.role;
            navigate(`/${role}`, { replace: true });
          }
        }
      } catch (err) {
        console.error('Error initializing auth:', err);
        setError(err as Error);
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();

    // 2) Listen for changes—but **do not auto‐navigate** on every SIGNED_IN
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);

        // Only react to SIGNED_OUT for navigation
        // and update user on TOKEN_REFRESHED / USER_UPDATED
        // No navigation on SIGNED_IN here!
        // if you want to handle token refresh or user update:
        // you can update state but not navigate.
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, [navigate]);

  // 3) Explicit login function (still navigates on true login)
  const login = async (email: string, password: string) => {
    try {
      setLoading(true);
      setError(null);
      const { session } = await signIn(email, password);
      if (session?.user) {
        setUser(session.user);
        const role = session.user.user_metadata.role;
        navigate(`/${role}`, { replace: true });
        toast.success('Successfully logged in!');
      }
    } catch (err) {
      setError(err as Error);
      toast.error('Failed to log in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  // 4) Explicit logout
  const logout = async () => {
    try {
      setLoading(true);
      setError(null);
      localStorage.clear();
      sessionStorage.clear();
      await signOut();
    } catch (signOutError) {
      console.error('Supabase sign out error:', signOutError);
    } finally {
      setUser(null);
      navigate('/', { replace: true });
      toast.success('Successfully logged out!');
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, error, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
