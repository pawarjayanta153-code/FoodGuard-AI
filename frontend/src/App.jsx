import React from 'react';
import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

const AppShell = lazy(() => import('./components/AppShell.jsx'));
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('./pages/AccountPages.jsx').then(module => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AccountPages.jsx').then(module => ({ default: module.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AccountPages.jsx').then(module => ({ default: module.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/AccountPages.jsx').then(module => ({ default: module.ResetPasswordPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const InventoryPage = lazy(() => import('./pages/InventoryPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const ProfilePage = lazy(() => import('./pages/AccountSettingsPage.jsx').then(module => ({ default: module.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/AccountSettingsPage.jsx').then(module => ({ default: module.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const FoodDetailPage = lazy(() => import('./pages/FoodDetailPage.jsx'));
const ScannerPage = lazy(() => import('./pages/ScannerPage.jsx'));
const PredictionPage = lazy(() => import('./pages/PredictionPage.jsx'));

function LoadingPage() { return <div className="route-loading"><span className="spinner" />Loading FoodGuard…</div>; }

function AuthGate() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <LoadingPage />;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location.pathname }} replace />;
}

function AdminGate() {
  const { user, ready } = useAuth();
  if (!ready) return <LoadingPage />;
  if (!user) return <Navigate to="/admin/login" replace />;
  if (user.role !== 'ADMIN') return <Navigate to="/app" replace />;
  return <AdminPage />;
}

export default function App() {
  return <Suspense fallback={<LoadingPage />}><Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/admin/login" element={<LoginPage adminMode />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/admin" element={<AdminGate />} />
    <Route element={<AuthGate />}>
      <Route path="/app" element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="inventory/new" element={<InventoryPage createOnLoad />} />
        <Route path="inventory/:id" element={<FoodDetailPage />} />
        <Route path="scan" element={<ScannerPage />} />
        <Route path="predict" element={<PredictionPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense>;
}
