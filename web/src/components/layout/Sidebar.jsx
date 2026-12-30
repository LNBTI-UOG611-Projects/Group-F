import { Link, NavLink } from "react-router-dom";
import "./layout.css";
import "./ConsentGate.css";

// Burgundy menu on the left. Each role passes its own menu items:
//   menu = [{ label: "Dashboard", to: "/main-admin", end: true }, ...]
// NavLink adds the "active" class to the current page (gold bar).
function Sidebar({ menu, roleLabel, open, onClose }) {
  return (
    <>
      {open && <div className="sidebar-overlay" onClick={onClose} aria-hidden="true" />}

      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Main menu">
        <div className="sidebar-brand">
          <div className="sidebar-logo">PCI</div>
          <div>
            <p className="sidebar-name">PCI Colombo</p>
            <p className="sidebar-role">{roleLabel}</p>
          </div>
        </div>

        <nav className="sidebar-nav">
          {menu.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className="sidebar-link"
              onClick={onClose} // close the drawer after choosing a page on a phone
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-help">
          <p>Need help?</p>
          <p>Contact support</p>
          <p className="sidebar-privacy"><Link to="/my-privacy" onClick={onClose}>My privacy</Link></p>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
