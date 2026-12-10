import { useAuth } from "../../context/AuthContext";
import { ROLE_LABELS } from "../../config/roles";

// Temporary home page for every role, so we can test login and redirects.
// Foundation B replaces it with each role's real pages.
function RolePlaceholder() {
  const { user, logout } = useAuth();

  return (
    <div style={{ padding: 32, fontFamily: "Segoe UI, Arial, sans-serif" }}>
      <h1 style={{ color: "#581C3D" }}>
        {ROLE_LABELS[user.role]} home
      </h1>
      <p>Logged in as {user.email}</p>
      <button
        type="button"
        onClick={logout}
        style={{
          background: "#581C3D",
          color: "#FFFFFF",
          border: "none",
          borderRadius: 6,
          padding: "10px 16px",
          cursor: "pointer",
        }}
      >
        Log out
      </button>
    </div>
  );
}

export default RolePlaceholder;