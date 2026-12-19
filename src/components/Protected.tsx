import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Protected() {
  const { user, loading, member } = useAuth();
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!member) return <Navigate to="/join" replace />;
  return <Outlet />;
}
