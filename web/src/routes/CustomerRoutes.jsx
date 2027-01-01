// Owner: Dulni (Customer). Pages for the Customer role, all under /customer (see config/roles.js).
// Only the owner edits this file: add your menu items and pages here.
import { Routes, Route, Navigate } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";
import CustomerDashboard from "../pages/customer/CustomerDashboard";
import CustomerProfile from "../pages/customer/CustomerProfile";
import ServiceLocations from "../pages/customer/ServiceLocations";
import ServiceRequests from "../pages/customer/ServiceRequests";
import ApprovedChemicals from "../pages/customer/ApprovedChemicals";
import TreatmentPlans from "../pages/customer/TreatmentPlans";
import ServiceReviews from "../pages/customer/ServiceReviews";

// Sidebar menu. "end: true" means the item is active only on that exact address.
const MENU = [
  { label: "Dashboard", to: "/customer", end: true },
  { label: "My Locations", to: "/customer/locations" },
  { label: "Service Requests", to: "/customer/service-requests" },
  { label: "Treatment Plans", to: "/customer/treatment-plans" },
  { label: "Rate Our Service", to: "/customer/reviews" },
  { label: "My Profile", to: "/customer/profile" },
  { label: "Approved Chemicals", to: "/customer/approved-chemicals" },
];

function CustomerRoutes() {
  return (
    <Routes>
      <Route element={<DashboardLayout menu={MENU} roleLabel="Customer" />}>
        <Route index element={<CustomerDashboard />} />
        <Route path="locations" element={<ServiceLocations />} />
        <Route path="service-requests" element={<ServiceRequests />} />
        <Route path="profile" element={<CustomerProfile />} />
        <Route path="approved-chemicals" element={<ApprovedChemicals />} />
        <Route path="treatment-plans" element={<TreatmentPlans />} />
        <Route path="reviews" element={<ServiceReviews />} />
        <Route path="*" element={<Navigate to="/customer" replace />} />
      </Route>
    </Routes>
  );
}

export default CustomerRoutes;