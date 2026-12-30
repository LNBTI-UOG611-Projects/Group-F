// Owner: Yasasmi (shared). The bell in the header, for every role.
// Calls the API (server/src/routes/notifications.routes.js):
//   GET   /api/notifications            mine, newest first, with the unread count
//   PATCH /api/notifications/:id/read   mark one as read
//   PATCH /api/notifications/read-all   mark all as read
// It checks for new notifications every minute while the page is open and visible.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import "./NotificationBell.css";

const BASE = "/api/notifications";
const CHECK_EVERY_MS = 60_000;

// "2026-12-30T06:00:00.000Z" -> "30 Dec, 11:30 am" (Sri Lanka time)
function formatWhen(iso) {
  return iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Colombo" })
    : "";
}

function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ unread: 0, items: [] });
  const [failed, setFailed] = useState(false);
  const box = useRef(null);

  // Load now, then every minute (not while the tab is hidden)
  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.hidden) return;
      try {
        const result = await api.get(BASE);
        if (!stopped) {
          setData(result);
          setFailed(false);
        }
      } catch {
        if (!stopped) setFailed(true);
      }
    }
    load();
    const timer = setInterval(load, CHECK_EVERY_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  // Close with Esc or a click outside
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    const onClick = (event) => box.current && !box.current.contains(event.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  async function openItem(item) {
    setOpen(false);
    if (!item.read) {
      try {
        setData(await api.patch(`${BASE}/${encodeURIComponent(item.id)}/read`, {}));
      } catch {
        // the link still opens; it will show as unread until the next check
      }
    }
    if (item.link) navigate(item.link);
  }

  async function markAll() {
    try {
      setData(await api.patch(`${BASE}/read-all`, {}));
    } catch {
      setFailed(true);
    }
  }

  const count = data.unread;
  return (
    <div className="bell" ref={box}>
      <button
        type="button"
        className="bell-button"
        aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications, none unread"}
        aria-expanded={open}
        aria-controls="bell-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {count > 0 && <span className="bell-badge" aria-hidden="true">{count > 9 ? "9+" : count}</span>}
      </button>

      {open && (
        <div className="bell-panel" id="bell-panel" role="region" aria-label="Notifications">
          <div className="bell-panel-head">
            <strong>Notifications</strong>
            {count > 0 && <button type="button" className="bell-link" onClick={markAll}>Mark all as read</button>}
          </div>
          {failed && <p className="bell-note" role="alert">Could not check for new notifications. We will try again.</p>}
          {data.items.length === 0 ? (
            <p className="bell-note">Nothing new. We will tell you here when something needs your attention.</p>
          ) : (
            <ul className="bell-list">
              {data.items.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`bell-item${item.read ? "" : " bell-unread"}`} onClick={() => openItem(item)}>
                    <span className="bell-item-title">{item.title}{!item.read && <span className="bell-sr"> (unread)</span>}</span>
                    <span className="bell-item-text">{item.message}</span>
                    <span className="bell-item-time">{formatWhen(item.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
