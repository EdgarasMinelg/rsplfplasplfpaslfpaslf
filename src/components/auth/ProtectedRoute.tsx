import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../lib/auth/AuthContext';
import { LoadingSpinner } from '../ui/LoadingSpinner';

interface ProtectedRouteProps {
  children: React.ReactNode;
  role?: 'manager' | 'operative';
}

export function ProtectedRoute({ children, role }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // 1) While auth state is initializing, render nothing (or a spinner)
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  // 2) If still no user, kick back to login
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 3) If a role is required and they don't match, send them home
  if (role && user.user_metadata.role !== role) {
    return <Navigate to={`/${user.user_metadata.role}`} replace />;
  }

  // 4) Otherwise render the protected content
  return <>{children}</>;
}
