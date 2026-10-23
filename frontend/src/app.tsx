import { lazy, Suspense } from "react";
import { Spinner } from "./components/common/Spinner";
import { Routes, Route, Navigate } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { DashboardPage } from "./routes/DashboardPage";
const ServiceDetailPage = lazy(() => import("./routes/ServiceDetailPage").then(module => ({ default: module.ServiceDetailPage })));
import { AlertsPage } from "./routes/AlertsPage";
import { SettingsPage } from "./routes/SettingsPage";

function App() {
  return (
    <AppLayout>
      <Suspense fallback={<Spinner />}><Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/services/:serviceId" element={<ServiceDetailPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<div className="page"><h1>Page not found</h1><a className="link" href="/dashboard">Return to dashboard</a></div>} />
      </Routes></Suspense>
    </AppLayout>
  );
}

export default App;
