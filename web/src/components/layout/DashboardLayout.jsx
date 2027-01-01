import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import ConsentGate from "./ConsentGate";
import "./layout.css";

// The frame every role's pages sit in: Sidebar + Header + the current page.
// Used as a parent route; <Outlet /> is where the current page appears.
// Example (in a role routes file):
//   <Route element={<DashboardLayout menu={MENU} roleLabel="Main Admin" />}>
//     <Route index element={<Dashboard />} />
//   </Route>
function DashboardLayout({ menu, roleLabel }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Header title = the menu item for the current address
  const current = menu.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  return (
    <div className="layout">
      <Sidebar
        menu={menu}
        roleLabel={roleLabel}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <div className="layout-main">
        <Header title={current?.label || roleLabel} onMenuClick={() => setMenuOpen(true)} />
        <main className="layout-content">
          <Outlet />
        </main>
      </div>
      <ConsentGate />
    </div>
  );
}

export default DashboardLayout;
