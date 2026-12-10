import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ROLE_HOME } from "../config/roles";

// Wrap a page (or a group of pages) to allow only some roles in.
// <ProtectedRoute allowedRoles={["sub_admin"]}> ...pages... </ProtectedRoute>
function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  // Still checking who is logged in: wait, don't redirect yet
  if (loading) {
    return <p style={{ padding: 24 }}>Loading...</p>;
  }

  // Not logged in: go to the login page
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Logged in, but this page is for another role: go to your own pages
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] || "/login"} replace />;
  }

  // Allowed: show the page(s)
  return children ?? <Outlet />;
}

export default ProtectedRoute;