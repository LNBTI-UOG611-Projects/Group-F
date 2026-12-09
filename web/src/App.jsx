import { Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/auth/Login";
import RolePlaceholder from "./pages/auth/RolePlaceholder";
import ProtectedRoute from "./components/ProtectedRoute";

// Minimal routes from Foundation A so login and role redirects can be tested.
// Foundation B (Yasasmi) replaces the placeholders with each role's route file.
function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        path="/main-admin/*"
        element={
          <ProtectedRoute allowedRoles={["main_admin"]}>
            <RolePlaceholder />
          </ProtectedRoute>
        }
      />
      <Route
        path="/sub-admin/*"
        element={
          <ProtectedRoute allowedRoles={["sub_admin"]}>
            <RolePlaceholder />
          </ProtectedRoute>
        }
      />
      <Route
        path="/customer/*"
        element={
          <ProtectedRoute allowedRoles={["customer"]}>
            <RolePlaceholder />
          </ProtectedRoute>
        }
      />
      <Route
        path="/employee/*"
        element={
          <ProtectedRoute allowedRoles={["employee"]}>
            <RolePlaceholder />
          </ProtectedRoute>
        }
      />

      {/* Anything else: the login page decides where you belong */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export default App;