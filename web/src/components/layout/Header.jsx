import { useAuth } from "../../context/AuthContext";
import { ROLE_LABELS } from "../../config/roles";
import Button from "../common/Button";
import NotificationBell from "./NotificationBell";
import "./layout.css";

// "admin@example.test" -> "AD" (shown in the avatar circle)
function initials(email = "") {
  return email.slice(0, 2).toUpperCase();
}

// White bar at the top: menu button (phones), page title, user and Log out.
function Header({ title, onMenuClick }) {
  const { user, logout } = useAuth();

  return (
    <header className="header">
      <button
        type="button"
        className="header-menu-button mobile-only"
        onClick={onMenuClick}
        aria-label="Open menu"
      >
        ☰
      </button>

      <h1 className="header-title">{title}</h1>

      {user && (
        <div className="header-user">
          <NotificationBell />
          <div className="header-avatar" aria-hidden="true">{initials(user.email)}</div>
          <div className="header-user-text">
            <p className="header-user-name">{user.email}</p>
            <p className="header-user-role">{ROLE_LABELS[user.role] || user.role}</p>
          </div>
          <Button variant="secondary" small onClick={logout}>
            Log out
          </Button>
        </div>
      )}
    </header>
  );
}

export default Header;
