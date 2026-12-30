// Owner: Sunera (Sub Admin). Pages for the Sub Admin role, all under /sub-admin (see config/roles.js).
// Only the owner edits this file: add your menu items and pages here.
import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";
import ServiceRequestsPage from "../pages/sub-admin/ServiceRequestsPage";
import RequestDetailPage from "../pages/sub-admin/RequestDetailPage";
import InspectionsPage from "../pages/sub-admin/InspectionsPage";
import DashboardPage from "../pages/sub-admin/DashboardPage";
import QuotationsPage from "../pages/sub-admin/QuotationsPage";

// Sidebar menu. "end: true" means the item is active only on that exact address.
const MENU = [
  { label: "Dashboard", to: "/sub-admin", end: true },
  { label: "Service Requests", to: "/sub-admin/service-requests" },
  { label: "Inspections", to: "/sub-admin/inspections" },
  { label: "Quotations", to: "/sub-admin/quotations" },
];

function SubAdminRoutes() {
  return (
    <Routes>
      <Route element={<DashboardLayout menu={MENU} roleLabel="Sub Admin" />}>
        <Route index element={<DashboardPage />} />
        <Route path="service-requests" element={<ServiceRequestsPage />} />
        <Route path="service-requests/:id" element={<RequestDetailPage />} />
        <Route path="inspections" element={<InspectionsPage />} />
        <Route path="quotations" element={<QuotationsPage />} />
        <Route path="*" element={<Navigate to="/sub-admin" replace />} />
      </Route>
    </Routes>
  );
}

export default SubAdminRoutes;
