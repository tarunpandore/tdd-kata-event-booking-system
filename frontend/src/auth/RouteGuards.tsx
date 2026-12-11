import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { SplashScreen } from '../pages/SplashScreen';
import { NotAuthorizedPage } from '../pages/NotAuthorizedPage';

export function ProtectedRoute() {
  const { user, isRestoring } = useAuth();
  const location = useLocation();

  if (isRestoring) {
    return <SplashScreen />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

export function AdminRoute() {
  const { user, isRestoring } = useAuth();
  const location = useLocation();

  if (isRestoring) {
    return <SplashScreen />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role !== 'admin') {
    return <NotAuthorizedPage />;
  }
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, isRestoring } = useAuth();

  if (isRestoring) {
    return <SplashScreen />;
  }
  if (user) {
    return <Navigate to={user.role === 'admin' ? '/admin/events' : '/'} replace />;
  }
  return <Outlet />;
}
