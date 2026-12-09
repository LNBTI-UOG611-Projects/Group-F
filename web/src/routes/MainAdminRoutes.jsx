// Owner: Yasasmi (Main Admin). Pages for the Main Admin role, all under /main-admin (see config/roles.js).
// Only the owner edits this file: add your menu items and pages here.
import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";
import PagePlaceholder from "../components/common/PagePlaceholder";

// Sidebar menu. "end: true" means the item is active only on that exact address.
const MENU = [
  { label: "Dashboard", to: "/main-admin", end: true },
  { label: "Categories", to: "/main-admin/categories" },
  { label: "Inventory", to: "/main-admin/inventory" },
  { label: "Leave Approvals", to: "/main-admin/leave-requests" },
];

function MainAdminRoutes() {
  return (
    <Routes>
      <Route element={<DashboardLayout menu={MENU} roleLabel="Main Admin" />}>
        <Route index element={<PagePlaceholder title="Dashboard" />} />
        <Route path="categories" element={<PagePlaceholder title="Categories" />} />
        <Route path="inventory" element={<PagePlaceholder title="Inventory" />} />
        <Route path="leave-requests" element={<PagePlaceholder title="Leave Approvals" />} />
        <Route path="*" element={<Navigate to="/main-admin" replace />} />
      </Route>
    </Routes>
  );
}

export default MainAdminRoutes;
