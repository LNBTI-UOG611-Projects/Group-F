import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb, ts } from "../testing/memoryDb.js";
import { createServiceReportService, reportNumber } from "../src/services/serviceReport.service.js";

const chemical = {
  itemId: "gel1", name: "Demo Gel (sample)", hazardLevel: "low", activeIngredient: "Demo ingredient",
  sideEffects: "Mild skin irritation.", precautions: "Keep away from children.", firstAid: "Wash with water.",
  reEntryHours: 4, extraCareFor: ["children"],
};

function plan(overrides = {}) {
  return {
    inspectionId: "insp-0001", requestId: "req1", customerId: "c1", locationId: "loc1",
    assignedEmployeeId: "e1", serviceCategoryId: "pest_control", version: 2, items: [chemical],
    precautionSummary: "Stay out of the kitchen for four hours.", reEntryHours: 4,
    warnings: ["Children at the premises: Demo Gel (sample) needs extra care."],
    status: "accepted", decidedAt: ts("2026-12-20T05:00:00Z"),
    treatmentStatus: "completed", treatmentCompletedAt: ts("2026-12-21T20:00:00Z"), // 22 Dec 01:30 in Sri Lanka
    treatmentCompletedByEmployeeId: "e1",
    precautionsChecked: ["explainedToCustomer", "peoplePetsAway", "foodCovered", "protectiveEquipment", "areaLeftSafe"],
    ...overrides,
  };
}

function makeDb() {
  return createMemoryDb({
    treatmentProposals: {
      "insp-0001": plan(),
      "insp-0002": plan({ inspectionId: "insp-0002", customerId: "c2", treatmentCompletedAt: ts("2026-12-22T10:00:00Z") }),
      "insp-0003": plan({ inspectionId: "insp-0003", treatmentStatus: "not_started", treatmentCompletedAt: null }), // not done
      "insp-0004": plan({ inspectionId: "insp-0004", status: "declined" }),                                        // declined
      "insp-0005": plan({ inspectionId: "insp-0005", status: "awaiting_consent" }),                                // not answered
    },
    siteInspections: {
      "insp-0001": { findings: "Cockroaches in the kitchen.", severity: "medium", scheduledAt: ts("2026-12-18T04:00:00Z"),
        startedAt: ts("2026-12-18T04:10:00Z"), completedAt: ts("2026-12-18T05:00:00Z") },
    },
    serviceRequests: { req1: { description: "Cockroaches", priority: "high", pestCategoryIds: ["cockroaches", "rats"] } },
    customers: { c1: { displayName: "Nimal Perera", contactNumber: "0771234567" }, c2: { displayName: "Other Customer" } },
    serviceLocations: { loc1: { name: "Home", addressLine1: "12 Lake Road", city: "Colombo", contactPerson: "Nimal" } },
    employees: { e1: { fullName: "Kasun Silva", employeeCode: "EMP-001" } },
    serviceCategories: { pest_control: { name: "Pest Control" } },
    pestCategories: { cockroaches: { name: "Cockroaches" }, rats: { name: "Rats" } },
    settings: { company: { hotline: "076 313 8402", email: "info@example.test", address: "Colombo" } },
  });
}

test("report number: Sri Lanka date of the finished treatment + last 4 letters of the job id", () => {
  assert.equal(reportNumber("insp-0001", new Date("2026-12-21T20:00:00Z").getTime()), "SR-20261222-0001");
  assert.equal(reportNumber("abcdefgh", new Date("2026-12-21T10:00:00Z").getTime()), "SR-20261221-EFGH");
});

test("list: only finished + accepted jobs, newest first, names filled in", async () => {
  const rows = await createServiceReportService(makeDb()).listReports();
  assert.deepEqual(rows.map((r) => r.inspectionId), ["insp-0002", "insp-0001"]);
  assert.equal(rows[1].customerName, "Nimal Perera");
  assert.equal(rows[1].serviceName, "Pest Control");
  assert.equal(rows[1].employeeName, "Kasun Silva");
});

test("list: a customer sees only their own, an employee only their own jobs", async () => {
  const service = createServiceReportService(makeDb());
  assert.deepEqual((await service.listReports({ customerId: "c1" })).map((r) => r.inspectionId), ["insp-0001"]);
  assert.deepEqual((await service.listReports({ customerId: "nobody" })), []);
  assert.equal((await service.listReports({ employeeId: "e1" })).length, 2);
  assert.equal((await service.listReports({ employeeId: "e9" })).length, 0);
});

test("report: has everything the customer keeps", async () => {
  const report = await createServiceReportService(makeDb()).getReport("insp-0001", { customerId: "c1" });
  assert.equal(report.reportNumber, "SR-20261222-0001");
  assert.equal(report.company.hotline, "076 313 8402");
  assert.equal(report.customer.name, "Nimal Perera");
  assert.equal(report.location.address, "12 Lake Road, Colombo");
  assert.deepEqual(report.pests, ["Cockroaches", "Rats"]);
  assert.equal(report.service.name, "Pest Control");
  assert.equal(report.inspection.findings, "Cockroaches in the kitchen.");
  assert.equal(report.inspection.severity, "medium");
  assert.equal(report.treatment.technician.name, "Kasun Silva");
  assert.equal(report.treatment.reEntryHours, 4);
  assert.equal(report.treatment.chemicals.length, 1);
  assert.equal(report.treatment.chemicals[0].firstAid, "Wash with water.");
  assert.equal(report.treatment.safetyChecks.length, 5);
  assert.match(report.treatment.safetyChecks[0], /explained to the customer/);
  assert.equal(report.treatment.acceptedAt, "2026-12-20T05:00:00.000Z");
  assert.equal(report.treatment.completedAt, "2026-12-21T20:00:00.000Z");
});

test("report: no internal ids or user ids are sent to the browser", async () => {
  const report = await createServiceReportService(makeDb()).getReport("insp-0001", {});
  const text = JSON.stringify(report);
  for (const secret of ["createdByUid", "decidedByUid", "userUid", "c1", "e1", "req1", "loc1"]) {
    assert.ok(!text.includes(`"${secret}"`), `${secret} must not be in the report`);
  }
});

test("report: safety text is never invented; a missing field stays empty", async () => {
  const db = makeDb();
  const bare = plan({ items: [{ itemId: "x", name: "Bare product" }], precautionSummary: "" });
  const service = createServiceReportService(createMemoryDb({
    treatmentProposals: { "insp-0001": bare }, settings: {},
  }));
  const report = await service.getReport("insp-0001");
  assert.equal(report.treatment.chemicals[0].firstAid, "");
  assert.equal(report.treatment.chemicals[0].precautions, "");
  assert.equal(report.company.hotline, null);
  void db;
});

test("report: 404 for another customer, an unfinished job, a declined plan and a bad id", async () => {
  const service = createServiceReportService(makeDb());
  const cases = [
    ["insp-0001", { customerId: "c2" }],
    ["insp-0001", { employeeId: "e2" }],
    ["insp-0003", {}],
    ["insp-0004", {}],
    ["insp-0005", {}],
    ["missing", {}],
    ["a/b", {}],
    ["", {}],
  ];
  for (const [id, scope] of cases) {
    await assert.rejects(() => service.getReport(id, scope), (error) => error.status === 404, `${id} ${JSON.stringify(scope)}`);
  }
});

test("a scope with a missing id sees nothing (never everything)", async () => {
  const service = createServiceReportService(makeDb());
  for (const scope of [{ customerId: null }, { customerId: undefined }, { customerId: "" }, { employeeId: null }]) {
    assert.deepEqual(await service.listReports(scope), [], JSON.stringify(scope));
    await assert.rejects(() => service.getReport("insp-0001", scope), (error) => error.status === 404);
  }
});
