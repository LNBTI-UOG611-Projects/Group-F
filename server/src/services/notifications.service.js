// Owner: Yasasmi (Leader). In-app notifications (the bell) and the optional email copy.
// See claude/notifications.md for who adds which notification.
//
// notifications/{id}:  uid (who gets it), type, title, message, link (an address inside the
//   website, for example "/customer/invoices/abc"), readAt (null until read), createdAt.
//
// Rules:
//  - a person reads and changes ONLY their own notifications (every query starts from req.user.uid)
//  - sending a notification must never break the action that caused it: notify() catches its own
//    errors and returns null (the failure is only written to the server log)
//  - an email copy is sent only when the caller passes email: true AND the person has an email
//    on their account. A failed email is logged, never shown as an error.
import { FieldValue, Timestamp } from "firebase-admin/firestore";

const MAX_LIST = 50;
const TYPE_PATTERN = /^[a-z_]{2,40}$/;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const toIso = (value) => (value instanceof Timestamp ? value.toDate().toISOString() : value?.toDate ? value.toDate().toISOString() : value ?? null);

// An address inside our website only ("/customer/invoices/1"), never another site
export const isInternalLink = (link) => typeof link === "string" && /^\/[A-Za-z0-9\-_/?=&.]*$/.test(link) && !link.startsWith("//");

export function createNotificationsService(db, { sendEmail = null, clock = () => new Date() } = {}) {
  // ---- finding people (so other services do not need to know how users are stored) ----
  async function uidForCustomer(customerId) {
    if (!customerId) return null;
    const snap = await db.collection("users").where("customerId", "==", customerId).get();
    return snap.docs[0]?.id ?? null;
  }
  async function uidForEmployee(employeeId) {
    if (!employeeId) return null;
    const snap = await db.collection("users").where("employeeId", "==", employeeId).get();
    return snap.docs[0]?.id ?? null;
  }
  async function uidsForRole(role) {
    const snap = await db.collection("users").where("role", "==", role).get();
    return snap.docs.filter((doc) => doc.data().status !== "archived").map((doc) => doc.id);
  }

  // ---- sending ----
  // notify({ uid, type, title, message, link?, email? })  -> the new id, or null when it was not sent
  async function notify({ uid, type, title, message, link = null, email = false }) {
    try {
      if (!uid || typeof uid !== "string" || uid.includes("/")) return null;
      if (!TYPE_PATTERN.test(type || "")) throw new Error(`bad notification type "${type}"`);
      const cleanTitle = String(title || "").trim().slice(0, 100);
      const cleanMessage = String(message || "").trim().slice(0, 300);
      if (!cleanTitle) throw new Error("a notification needs a title");
      if (link && !isInternalLink(link)) throw new Error(`bad notification link "${link}"`);

      const ref = db.collection("notifications").doc();
      await ref.set({
        uid, type, title: cleanTitle, message: cleanMessage, link: link || null,
        readAt: null, createdAt: FieldValue.serverTimestamp(),
      });

      if (email && sendEmail) {
        try {
          const user = await db.collection("users").doc(uid).get();
          const address = user.exists ? user.data().email : null;
          if (address) await sendEmail({ to: address, subject: `PCI Colombo: ${cleanTitle}`, text: `${cleanTitle}\n\n${cleanMessage}\n\nSign in to see more: ${process.env.CLIENT_ORIGIN || ""}${link || ""}` });
        } catch (error) {
          console.error("Notification email failed:", error.message);
        }
      }
      return ref.id;
    } catch (error) {
      console.error("Notification not sent:", error.message);
      return null;
    }
  }

  const notifyCustomer = async (customerId, details) => notify({ ...details, uid: await uidForCustomer(customerId).catch(() => null) });
  const notifyEmployee = async (employeeId, details) => notify({ ...details, uid: await uidForEmployee(employeeId).catch(() => null) });
  async function notifyRole(role, details) {
    const uids = await uidsForRole(role).catch(() => []);
    return Promise.all(uids.map((uid) => notify({ ...details, uid })));
  }

  // ---- reading (always for one signed-in person) ----
  function requireUid(uid) {
    if (!uid || typeof uid !== "string") throw httpError(401, "Sign in again");
  }

  async function mine(uid) {
    requireUid(uid);
    const snap = await db.collection("notifications").where("uid", "==", uid).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  const shape = (n) => ({
    id: n.id, type: n.type, title: n.title, message: n.message, link: n.link || null,
    read: Boolean(n.readAt), createdAt: toIso(n.createdAt),
  });

  // Newest first, at most 50, plus how many are unread (all of them, not only the 50 shown)
  async function list(uid) {
    const all = await mine(uid);
    const millis = (n) => (n.createdAt?.toMillis ? n.createdAt.toMillis() : 0);
    all.sort((a, b) => millis(b) - millis(a));
    return { unread: all.filter((n) => !n.readAt).length, items: all.slice(0, MAX_LIST).map(shape) };
  }

  async function markRead(uid, id) {
    requireUid(uid);
    if (typeof id !== "string" || !id || id.includes("/")) throw httpError(404, "Notification not found");
    const ref = db.collection("notifications").doc(id);
    const doc = await ref.get();
    if (!doc.exists || doc.data().uid !== uid) throw httpError(404, "Notification not found"); // never reveal other people's
    if (!doc.data().readAt) await ref.update({ readAt: Timestamp.fromDate(clock()) });
    return list(uid);
  }

  async function markAllRead(uid) {
    const unread = (await mine(uid)).filter((n) => !n.readAt);
    await Promise.all(unread.map((n) => db.collection("notifications").doc(n.id).update({ readAt: Timestamp.fromDate(clock()) })));
    return list(uid);
  }

  return { notify, notifyCustomer, notifyEmployee, notifyRole, uidForCustomer, uidForEmployee, uidsForRole, list, markRead, markAllRead };
}
