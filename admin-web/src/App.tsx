import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AdminLayout from "./components/AdminLayout";
import { Spinner } from "./components/ui";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import StationsPage from "./pages/StationsPage";
import RecordsPage from "./pages/RecordsPage";
import PersonDetailPage from "./pages/PersonDetailPage";
import CSRPage from "./pages/CSRPage";
import CasesPage from "./pages/CasesPage";
import OfficialsPage from "./pages/OfficialsPage";
import VerificationsPage from "./pages/VerificationsPage";
import ReportsPage from "./pages/ReportsPage";
import AuditLogsPage from "./pages/AuditLogsPage";
import LiveScannerPage from "./pages/LiveScannerPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Verifying Super Administrator session..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="stations" element={<StationsPage />} />
            <Route path="records" element={<RecordsPage />} />
            <Route path="records/:personId" element={<PersonDetailPage />} />
            <Route path="csr" element={<CSRPage />} />
            <Route path="cases" element={<CasesPage />} />
            <Route path="officials" element={<OfficialsPage />} />
            <Route path="verifications" element={<VerificationsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
            <Route path="live-scanner" element={<LiveScannerPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
