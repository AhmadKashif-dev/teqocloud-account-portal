import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import type { CognitoClient } from './auth/cognito';
import { Layout } from './components/Layout';
import { GuestOnly, RequireAuth } from './components/RouteGuards';
import { ConfigProvider } from './config/ConfigContext';
import type { AppConfig } from './config/config';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/profile" replace />} />
        <Route element={<GuestOnly />}>
          <Route path="register" element={<RegisterPage />} />
          <Route path="login" element={<LoginPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="profile" element={<ProfilePage />} />
          <Route path="change-password" element={<ChangePasswordPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Providers + routes. The router is supplied by the caller (BrowserRouter or MemoryRouter). */
export function App({ config, cognito }: { config: AppConfig; cognito?: CognitoClient }) {
  return (
    <ConfigProvider config={config}>
      <AuthProvider cognito={cognito}>
        <AppRoutes />
      </AuthProvider>
    </ConfigProvider>
  );
}
