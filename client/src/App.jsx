import { Routes, Route } from "react-router-dom";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Register from "./pages/Register";
import Unauthorized from "./pages/Unauthorized";
import Layout from "./components/layout/AppSidebar";
import RequireAuth from "./pages/RequireAuth";
import Admin from "./pages/Admin";
import PersistLogin from "./pages/PersistLogin";
import Users from "./pages/Users";
import Device from "./pages/Device";
import Automation from "./pages/Automation";
import Reports from "./pages/Reports";
import Notifications from "./pages/Notifications";
import NotFound from "./pages/NotFound";
import { NotificationProvider } from "./context/NotificationContext";
import { Toaster } from "./components/ui/sonner";

function App() {
  return (
    <>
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
      <Toaster />
    </>
  );
}

export default App;
