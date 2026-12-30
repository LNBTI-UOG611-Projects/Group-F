// Owner: Yasasmi (Main Admin). Chemical usage report: how much of each chemical was used, received and is left.
// Read only. It is built from records that already exist:
//   stockMovements  "consumption" = stock used or issued, "receipt" = stock received (recorded by staff)
//   inventoryItems  the chemicals (itemType "chemical"), their unit, stock on hand and reorder level
//   treatmentProposals  accepted plans whose treatment was completed, and which chemicals they named
// The period (from / to, Sri Lanka days) limits used / received / jobs. "On hand" is always as of now.
// The system does not guess how much a job used: quantities come only from the stock movements staff record.
import { Timestamp } from "firebase-admin/firestore";

const DAY = 24 * 60 * 60 * 1000;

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
const iso = (value) => (value instanceof Timestamp || value?.toDate ? value.toDate().toISOString() : null);

export function createChemicalUsageService(db) {
  async function getUsage({ from, to } = {}) {
    const start = from ? dayStart(from) : null;
    const endDay = to ? dayStart(to) : null;
    if ((from && start === null) || (to && endDay === null)) throw httpError(400, "Dates must look like 2026-12-31");
    const end = endDay === null ? null : endDay + DAY;
    if (start !== null && end !== null && start >= end) throw httpError(400, "The start date must be before the end date");
    const inRange = (ms) => (start === null || ms >= start) && (end === null || ms < end);

    const [itemSnap, movementSnap, planSnap] = await Promise.all([
      db.collection("inventoryItems").where("itemType", "==", "chemical").get(),
      db.collection("stockMovements").get(),
      db.collection("treatmentProposals").where("treatmentStatus", "==", "completed").get(),
    ]);

    const rows = new Map();
    for (const doc of itemSnap.docs) {
      const item = doc.data();
      rows.set(doc.id, {
        itemId: doc.id,
        name: item.name,
        sku: item.sku || "",
        unit: item.unit || "",
        status: item.status || "active",
        approvalStatus: item.approvalStatus || null,
        used: 0,
        received: 0,
        movements: 0,
        jobs: 0,
        lastUsedMs: 0,
        onHand: item.quantityOnHand || 0,
        reorderLevel: item.reorderLevel || 0,
        low: (item.quantityOnHand || 0) <= (item.reorderLevel || 0),
      });
    }

    for (const doc of movementSnap.docs) {
      const move = doc.data();
      const row = rows.get(move.inventoryItemId);
      const at = millis(move.createdAt);
      if (!row || !inRange(at)) continue;
      row.movements += 1;
      if (move.movementType === "consumption") {
        row.used += move.quantity || 0;
        row.lastUsedMs = Math.max(row.lastUsedMs, at);
      } else if (move.movementType === "receipt") {
        row.received += move.quantity || 0;
      }
    }

    // Jobs: accepted plans whose treatment was finished in the period that named this chemical
    for (const doc of planSnap.docs) {
      const plan = doc.data();
      if (plan.status !== "accepted" || !inRange(millis(plan.treatmentCompletedAt))) continue;
      const named = new Set((plan.items || []).map((item) => item.itemId));
      for (const itemId of named) {
        const row = rows.get(itemId);
        if (row) row.jobs += 1;
      }
    }

    const list = [...rows.values()]
      .map(({ lastUsedMs, ...row }) => ({ ...row, lastUsedAt: lastUsedMs ? new Date(lastUsedMs).toISOString() : null }))
      .sort((a, b) => b.used - a.used || b.jobs - a.jobs || a.name.localeCompare(b.name));

    return {
      period: { from: from || null, to: to || null },
      generatedAt: new Date().toISOString(),
      totals: {
        chemicals: list.length,
        used: list.filter((row) => row.used > 0).length,
        lowStock: list.filter((row) => row.low && row.status === "active").length,
        jobsFinished: list.reduce((sum, row) => sum + row.jobs, 0),
      },
      rows: list,
    };
  }

  return { getUsage };
}
