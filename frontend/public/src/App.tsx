import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import AppShell from "@/components/AppShell";
import RequireAdmin from "@/components/RequireAdmin";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import StockPage from "@/pages/StockPage";
import UsagePage from "@/pages/UsagePage";
import AdditionPage from "@/pages/AdditionPage";
import EvaluationPage from "@/pages/EvaluationPage";
import ReportsPage from "@/pages/ReportsPage";
import SettingsPage from "@/pages/SettingsPage";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/stock" element={<StockPage />} />
          <Route
            path="/usage"
            element={
              <RequireAdmin>
                <UsagePage />
              </RequireAdmin>
            }
          />
          <Route
            path="/additions"
            element={
              <RequireAdmin>
                <AdditionPage />
              </RequireAdmin>
            }
          />
          <Route path="/evaluation" element={<EvaluationPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route
            path="/settings"
            element={
              <RequireAdmin>
                <SettingsPage />
              </RequireAdmin>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster />
    </>
  );
}
