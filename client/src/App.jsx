import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { LoaderCircle } from "lucide-react";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Unauthorized from "./pages/Unauthorized";
import PersistLogin from "./pages/PersistLogin";
import RequireAuth from "./pages/RequireAuth";
import Layout from "./components/layout/AppSidebar";
import ErrorBoundary from "./components/layout/ErrorBoundary";
import ConnectionBanner from "./components/layout/ConnectionBanner";
import { NotificationProvider } from "./context/NotificationContext";
import { Toaster } from "./components/ui/sonner";

// Lazy-load các trang nặng (MapLibre, Turf, Recharts) để giảm mạnh bundle ban đầu
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Device = lazy(() => import("./pages/Device"));
const Automation = lazy(() => import("./pages/Automation"));
const Reports = lazy(() => import("./pages/Reports"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Users = lazy(() => import("./pages/Users"));
const Admin = lazy(() => import("./pages/Admin"));
const NotFound = lazy(() => import("./pages/NotFound"));

const PageLoader = () => (
  <div className="flex min-h-[60dvh] items-center justify-center bg-paper text-ink-muted">
    <div className="flex items-center gap-2 rounded-pill border border-rule bg-paper-2 px-4 py-2 text-xs font-medium">
      <LoaderCircle className="size-4 animate-spin text-signal" />
      <span>Đang tải trang…</span>
    </div>
  </div>
);

function App() {
  return (
    <ErrorBoundary>
      <ConnectionBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="unauthorized" element={<Unauthorized />} />

          <Route element={<PersistLogin />}>
            <Route
              path="/"
              element={
                <NotificationProvider>
                  <Layout />
                </NotificationProvider>
              }
            >
              <Route element={<RequireAuth allowedRoles={["user", "admin"]} />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="user">
                  <Route path="account" element={<Users />} />
                  <Route path="settings" element={<Users />} />
                  <Route path="devices" element={<Device />} />
                  <Route path="automation" element={<Automation />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="notifications" element={<Notifications />} />
                </Route>
              </Route>

              <Route element={<RequireAuth allowedRoles={["admin"]} />}>
                <Route path="admin" element={<Admin />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Toaster />
    </ErrorBoundary>
  );
}

export default App;
