import { Outlet, Navigate, useLocation } from "react-router-dom";
import useAuth from "../hooks/useAuth";

const RequireAuth = ({ allowedRole, allowedRoles }) => {
  const { auth } = useAuth();
  const location = useLocation();

  const roles = Array.isArray(allowedRoles)
    ? allowedRoles
    : allowedRole
      ? [allowedRole]
      : [];

  const isAuthorized = roles.length === 0 || roles.includes(auth?.role);

  return isAuthorized && auth?.accessToken ? (
    <Outlet />
  ) : auth?.accessToken ? (
    <Navigate to="/unauthorized" state={{ from: location }} replace />
  ) : (
    <Navigate to="/" state={{ from: location }} replace />
  );
};

export default RequireAuth;
