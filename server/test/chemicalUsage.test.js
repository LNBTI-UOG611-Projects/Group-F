import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb, ts } from "../testing/memoryDb.js";
import { createChemicalUsageService } from "../src/services/chemicalUsage.service.js";

const move = (item, type, quantity, iso) => ({ inventoryItemId: item, movementType: type, quantity, createdAt: ts(iso) });

function makeDb() {
  return createMemoryDb({
    inventoryItems: {
      gel: { name: "Demo Gel (sample)", itemType: "chemical", sku: "GEL-1", unit: "tube", quantityOnHand: 4, reorderLevel: 5, status: "active", approvalStatus: "approved" },
      spray: { name: "Demo Spray (sample)", itemType: "chemical", sku: "SPR-1", unit: "bottle", quantityOnHand: 20, reorderLevel: 5, status: "active", approvalStatus: "approved" },
      bait: { name: "Unused Bait (sample)", itemType: "chemical", sku: "BAIT-1", unit: "box", quantityOnHand: 9, reorderLevel: 2, status: "active" },
      mask: { name: "Face mask", itemType: "equipment", sku: "MASK", unit: "box", quantityOnHand: 1, reorderLevel: 5, status: "active" },
    },
    stockMovements: {
      m1: move("gel", "receipt", 20, "2026-12-01T05:00:00Z"),
      m2: move("gel", "consumption", 6, "2026-12-10T05:00:00Z"),
      m3: move("gel", "consumption", 10, "2026-12-20T05:00:00Z"),
      m4: move("spray", "consumption", 3, "2026-12-20T06:00:00Z"),
      m5: move("mask", "consumption", 1, "2026-12-20T06:00:00Z"),          // not a chemical
      m6: move("ghost", "consumption", 99, "2026-12-20T06:00:00Z"),        // item no longer exists
      m7: move("gel", "consumption", 2, "2026-12-29T19:00:00Z"),           // 30 Dec 00:30 in Sri Lanka
    },
    treatmentProposals: {
      p1: { status: "accepted", treatmentStatus: "completed", treatmentCompletedAt: ts("2026-12-21T20:00:00Z"), items: [{ itemId: "gel" }, { itemId: "spray" }] },
      p2: { status: "accepted", treatmentStatus: "completed", treatmentCompletedAt: ts("2026-12-25T05:00:00Z"), items: [{ itemId: "gel" }, { itemId: "gel" }] }, // counted once per job
      p3: { status: "declined", treatmentStatus: "completed", treatmentCompletedAt: ts("2026-12-25T05:00:00Z"), items: [{ itemId: "bait" }] },                // declined: not a job
    },
  });
}

test("totals per chemical, only chemicals, most used first", async () => {
  const r = await createChemicalUsageService(makeDb()).getUsage();
  assert.deepEqual(r.rows.map((x) => x.itemId), ["gel", "spray", "bait"], "equipment and missing items are left out");
  const gel = r.rows[0];
  assert.equal(gel.used, 18);
  assert.equal(gel.received, 20);
  assert.equal(gel.movements, 4);
  assert.equal(gel.jobs, 2, "two finished jobs named it (a plan naming it twice counts once)");
  assert.equal(gel.onHand, 4);
  assert.equal(gel.low, true);
  assert.equal(gel.unit, "tube");
  assert.equal(gel.lastUsedAt, "2026-12-29T19:00:00.000Z");
  const bait = r.rows[2];
  assert.deepEqual([bait.used, bait.jobs, bait.lastUsedAt, bait.low], [0, 0, null, false], "a declined plan is not a job");
  assert.deepEqual(r.totals, { chemicals: 3, used: 2, lowStock: 1, jobsFinished: 3 });
});

test("the period limits used, received and jobs (Sri Lanka days) but not what is on hand", async () => {
  const s = createChemicalUsageService(makeDb());
  let r = await s.getUsage({ from: "2026-12-30", to: "2026-12-30" });
  assert.equal(r.rows[0].used, 2, "00:30 on 30 Dec in Sri Lanka belongs to 30 Dec");
  assert.equal(r.rows[0].received, 0);
  assert.equal(r.rows[0].onHand, 4);

  r = await s.getUsage({ from: "2026-12-01", to: "2026-12-15" });
  assert.equal(r.rows.find((x) => x.itemId === "gel").used, 6);
  assert.equal(r.rows.find((x) => x.itemId === "gel").received, 20);
  assert.equal(r.rows.find((x) => x.itemId === "gel").jobs, 0);

  r = await s.getUsage({ from: "2026-12-22", to: "2026-12-31" }); // p1 finished 22 Dec 01:30 Sri Lanka, p2 on 25 Dec
  assert.equal(r.rows.find((x) => x.itemId === "gel").jobs, 2);
});

test("bad dates are refused with a clear message", async () => {
  const s = createChemicalUsageService(makeDb());
  for (const input of [{ from: "1/1/2026" }, { to: "2026-02-30" }]) {
    await assert.rejects(s.getUsage(input), (e) => e.status === 400 && /Dates/.test(e.message));
  }
  await assert.rejects(s.getUsage({ from: "2026-12-31", to: "2026-12-01" }), (e) => e.status === 400 && /before/.test(e.message));
});
