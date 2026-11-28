import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';

/** Only signed-in users get through; everyone else is sent to /login and brought back after. */
export function RequireAuth() {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/**
 * Login and registration make no sense when already signed in. Right after a login this
 * also sends the user on to the page they originally asked for (state.from).
 */
export function GuestOnly() {
  const { session } = useAuth();
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (session) return <Navigate to={from ?? '/profile'} replace />;
  return <Outlet />;
}
