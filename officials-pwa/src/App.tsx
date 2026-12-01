import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { PwaInstallProvider } from "./context/PwaInstallContext";
import PwaLayout from "./components/PwaLayout";
import { Spinner } from "./components/ui";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import VisitorVerifyPage from "./pages/VisitorVerifyPage";
import AlertsPage from "./pages/AlertsPage";
import CasesPage from "./pages/CasesPage";
import PersonHistoryPage from "./pages/PersonHistoryPage";
import ReportsPage from "./pages/ReportsPage";
import ProfilePage from "./pages/ProfilePage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Verifying authorized official session..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <PwaInstallProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <PwaLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<HomePage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="verify" element={<VisitorVerifyPage />} />
              <Route path="alerts" element={<AlertsPage />} />
              <Route path="cases" element={<CasesPage />} />
              <Route path="records/:personId" element={<PersonHistoryPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </PwaInstallProvider>
  );
}
