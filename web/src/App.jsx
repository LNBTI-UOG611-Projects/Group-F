import { Navigate, Route, Routes } from "react-router-dom";
import "./styles/global.css"; // colours, fonts and responsive helpers for every page
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import HomePage from "./pages/public/HomePage";
import PrivacyPolicy from "./pages/public/PrivacyPolicy";
import MyPrivacy from "./pages/common/MyPrivacy";
import ProtectedRoute from "./components/ProtectedRoute";
import FeedbackProvider from "./components/common/FeedbackProvider";
import MainAdminRoutes from "./routes/MainAdminRoutes";
import SubAdminRoutes from "./routes/SubAdminRoutes";
import CustomerRoutes from "./routes/CustomerRoutes";
import EmployeeRoutes from "./routes/EmployeeRoutes";

// The whole web app. Each role's pages live in its own route file (routes/),
// owned by that member. ProtectedRoute (Foundation A) lets only that role in.
function App() {
  return (
    // FeedbackProvider: our own confirmation dialogs and toast messages for every page
    <FeedbackProvider>
      <Routes>
        {/* Public home page: what visitors see first */}
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        {/* The privacy policy is public; "My privacy" is for every signed-in role */}
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route
          path="/my-privacy"
          element={
            <ProtectedRoute allowedRoles={["main_admin", "sub_admin", "customer", "employee"]}>
              <MyPrivacy />
            </ProtectedRoute>
          }
        />

        <Route
          path="/main-admin/*"
          element={
            <ProtectedRoute allowedRoles={["main_admin"]}>
              <MainAdminRoutes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sub-admin/*"
          element={
            <ProtectedRoute allowedRoles={["sub_admin"]}>
              <SubAdminRoutes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer/*"
          element={
            <ProtectedRoute allowedRoles={["customer"]}>
              <CustomerRoutes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employee/*"
          element={
            <ProtectedRoute allowedRoles={["employee"]}>
              <EmployeeRoutes />
            </ProtectedRoute>
          }
        />

        {/* Anything else: the login page decides where you belong */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </FeedbackProvider>
  );
}

export default App;
