// Owner: Yasasmi (Main Admin). Pages for the Main Admin role, all under /main-admin (see config/roles.js).
// Only the owner edits this file: add your menu items and pages here.
import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";
import Dashboard from "../pages/main-admin/Dashboard";
import Categories from "../pages/main-admin/Categories";
import Inventory from "../pages/main-admin/Inventory";
import LeaveRequests from "../pages/main-admin/LeaveRequests";
import Users from "../pages/main-admin/Users";
import SafetyDocuments from "../pages/main-admin/SafetyDocuments";
import Reviews from "../pages/main-admin/Reviews";
import Reports from "../pages/main-admin/Reports";
import { ServiceReports, ServiceReportView } from "../pages/main-admin/ServiceReports";
import { Invoices, InvoiceView } from "../pages/main-admin/Invoices";
import ChemicalUsage from "../pages/main-admin/ChemicalUsage";
import AuditLog from "../pages/main-admin/AuditLog";
import PrivacyRequests from "../pages/main-admin/PrivacyRequests";
import Settings from "../pages/main-admin/Settings";

// Sidebar menu. "end: true" means the item is active only on that exact address.
const MENU = [
  { label: "Dashboard", to: "/main-admin", end: true },
  { label: "Categories", to: "/main-admin/categories" },
  { label: "Inventory", to: "/main-admin/inventory" },
  { label: "Safety Documents", to: "/main-admin/safety-documents" },
  { label: "Customer Reviews", to: "/main-admin/reviews" },
  { label: "Leave Approvals", to: "/main-admin/leave-requests" },
  { label: "Users", to: "/main-admin/users" },
  { label: "Service Reports", to: "/main-admin/service-reports" },
  { label: "Invoices", to: "/main-admin/invoices" },
  { label: "Reports", to: "/main-admin/reports" },
  { label: "Chemical Usage", to: "/main-admin/chemical-usage" },
  { label: "Audit Log", to: "/main-admin/audit-log" },
  { label: "Privacy Requests", to: "/main-admin/privacy-requests" },
  { label: "Settings", to: "/main-admin/settings" },
];

function MainAdminRoutes() {
  return (
    <Routes>
      <Route element={<DashboardLayout menu={MENU} roleLabel="Main Admin" />}>
        <Route index element={<Dashboard />} />
        <Route path="categories" element={<Categories />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="safety-documents" element={<SafetyDocuments />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="leave-requests" element={<LeaveRequests />} />
        <Route path="users" element={<Users />} />
        <Route path="service-reports" element={<ServiceReports />} />
        <Route path="service-reports/:inspectionId" element={<ServiceReportView />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="invoices/:inspectionId" element={<InvoiceView />} />
        <Route path="reports" element={<Reports />} />
        <Route path="chemical-usage" element={<ChemicalUsage />} />
        <Route path="audit-log" element={<AuditLog />} />
        <Route path="privacy-requests" element={<PrivacyRequests />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/main-admin" replace />} />
      </Route>
    </Routes>
  );
}

export default MainAdminRoutes;
