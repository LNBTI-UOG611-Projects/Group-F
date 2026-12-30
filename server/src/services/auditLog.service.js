// Owner: Yasasmi (Leader). Reads the audit log (see middleware/auditLog.js). Read only: records are never
// edited or deleted from the website. Main Admin only (the route checks the role).
//   listEntries({ from, to, role, q, limit })  newest first
// Dates are Sri Lanka days ("YYYY-MM-DD"). The collection is small, so we filter in JavaScript.
import { Timestamp } from "firebase-admin/firestore";

const DAY = 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;
export const ROLES = ["main_admin", "sub_admin", "employee", "customer"];

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function dayStart(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || "")) return null;
  const check = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== text) return null;
  return Date.parse(`${text}T00:00:00+05:30`);
}

const millis = (value) => (value?.toMillis ? value.toMillis() : 0);

export function createAuditLogService(db) {
  async function listEntries({ from, to, role, q, limit } = {}) {
    const start = from ? dayStart(from) : null;
    const endDay = to ? dayStart(to) : null;
    if ((from && start === null) || (to && endDay === null)) throw httpError(400, "Dates must look like 2026-12-31");
    const end = endDay === null ? null : endDay + DAY;
    if (start !== null && end !== null && start >= end) throw httpError(400, "The start date must be before the end date");
    if (role && !ROLES.includes(role)) throw httpError(400, "Unknown role");
    const max = Math.min(Math.max(Number.parseInt(limit, 10) || DEFAULT_LIMIT, 1), MAX_LIMIT);
    const text = typeof q === "string" ? q.trim().toLowerCase() : "";

    const snapshot = await (role ? db.collection("auditLogs").where("actorRole", "==", role) : db.collection("auditLogs")).get();
    const matching = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((entry) => {
        const at = millis(entry.createdAt);
        if (start !== null && at < start) return false;
        if (end !== null && at >= end) return false;
        return !text || [entry.actorEmail, entry.action, entry.targetId, entry.actorRole].join(" ").toLowerCase().includes(text);
      })
      .sort((a, b) => millis(b.createdAt) - millis(a.createdAt));

    return {
      total: matching.length,
      shown: Math.min(matching.length, max),
      entries: matching.slice(0, max).map((entry) => ({
        id: entry.id,
        at: entry.createdAt instanceof Timestamp || entry.createdAt?.toDate ? entry.createdAt.toDate().toISOString() : null,
        actorEmail: entry.actorEmail || "-",
        actorRole: entry.actorRole,
        action: entry.action,
        method: entry.method,
        targetId: entry.targetId || null,
      })), // no uid, route or status in the reply: the page does not need them
    };
  }

  return { listEntries };
}
