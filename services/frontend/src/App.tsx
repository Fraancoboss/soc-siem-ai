import { Navigate, Route, Routes } from "react-router-dom";

import AppShell from "./components/layout/AppShell";
import PublicShell from "./components/layout/PublicShell";
import { useAuth } from "./context/AuthContext";
import AccountPage from "./pages/AccountPage";
import AnalystNotesPage from "./pages/AnalystNotesPage";
import DashboardPage from "./pages/DashboardPage";
import IntelWorkspacePage from "./pages/IntelWorkspacePage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import MitrePage from "./pages/MitrePage";
import MyNewsPage from "./pages/MyNewsPage";
import PricingPage from "./pages/PricingPage";
import RegisterPage from "./pages/RegisterPage";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-soc-muted">
        Loading workspace...
      </div>
    );
  }

  if (user) {
    return (
      <AppShell>
        <Routes>
          <Route path="/" element={<Navigate to="/my-news" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/intel" element={<IntelWorkspacePage />} />
          <Route path="/fresh" element={<Navigate to="/my-news" replace />} />
          <Route
            path="/my-news"
            element={
              user.plan === "pro" ? (
                <MyNewsPage />
              ) : (
                <Navigate to="/account#billing" replace />
              )
            }
          />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/pricing" element={<Navigate to="/account#billing" replace />} />
          <Route path="/mitre" element={<MitrePage />} />
          <Route path="/notes" element={<AnalystNotesPage />} />
          <Route path="/profile" element={<Navigate to="/account#profile" replace />} />
          <Route path="/login" element={<Navigate to="/my-news" replace />} />
          <Route path="/register" element={<Navigate to="/my-news" replace />} />
          <Route path="*" element={<Navigate to="/my-news" replace />} />
        </Routes>
      </AppShell>
    );
  }

  return (
    <PublicShell>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/dashboard" element={<Navigate to="/login" replace />} />
        <Route path="/intel" element={<Navigate to="/login" replace />} />
        <Route path="/fresh" element={<Navigate to="/my-news" replace />} />
        <Route path="/my-news" element={<Navigate to="/login" replace />} />
        <Route path="/mitre" element={<Navigate to="/login" replace />} />
        <Route path="/notes" element={<Navigate to="/login" replace />} />
        <Route path="/account" element={<Navigate to="/login" replace />} />
        <Route path="/profile" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </PublicShell>
  );
}
