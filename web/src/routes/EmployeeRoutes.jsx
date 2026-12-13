// Owner: Sasindi (Employee). Pages for the Employee role, all under /employee (see config/roles.js).
// Only the owner edits this file: add your menu items and pages here.
import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";
import PagePlaceholder from "../components/common/PagePlaceholder";
import MyInspectionsPage from "../pages/employee/MyInspectionsPage";
import InspectionDetailPage from "../pages/employee/InspectionDetailPage";
import LeavePage from "../pages/employee/LeavePage";
import WorkHistoryPage from "../pages/employee/WorkHistoryPage";

// Sidebar menu. "end: true" means the item is active only on that exact address.
const MENU = [
  { label: "Dashboard", to: "/employee", end: true },
  { label: "My Inspections", to: "/employee/inspections" },
  { label: "Leave", to: "/employee/leave-requests" },
  { label: "Work History", to: "/employee/history" },
];

function EmployeeRoutes() {
  return (
    <Routes>
      <Route element={<DashboardLayout menu={MENU} roleLabel="Employee" />}>
        <Route index element={<PagePlaceholder title="Dashboard" />} />
        <Route path="inspections" element={<MyInspectionsPage />} />
        <Route path="inspections/:id" element={<InspectionDetailPage />} />
        <Route path="leave-requests" element={<LeavePage />} />
        <Route path="history" element={<WorkHistoryPage />} />
        <Route path="*" element={<Navigate to="/employee" replace />} />
      </Route>
    </Routes>
  );
}

export default EmployeeRoutes;