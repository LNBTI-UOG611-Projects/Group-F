// Owner: Sunera (Sub Admin). Tests for the employee availability check
// (no double booking within 2 hours, no booking on approved leave).
// Run from the server folder:  node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { Timestamp } from "firebase-admin/firestore";
import { createFakeDb } from "../testing/fakeDb.js";
import { createSubAdminService } from "../src/services/subAdmin.service.js";

// Times in Sri Lanka time (+05:30), far in the future so "must be in the future" passes
const at = (text) => `2030-01-10T${text}:00+05:30`;
const stamp = (text) => Timestamp.fromDate(new Date(at(text)));

// A fresh database for each test: one pending request, two active employees,
// and e1 already has a scheduled inspection at 10:00
function setup(extra = {}) {
  const db = createFakeDb({
    serviceRequests: { r1: { status: "pending", customerId: "c1", locationId: "l1" } },
    employees: { e1: { status: "active" }, e2: { status: "active" } },
    siteInspections: {
      i1: { requestId: "old", assignedEmployeeId: "e1", status: "scheduled", scheduledAt: stamp("10:00") },
    },
    leaveRequests: {},
    ...extra,
  });
  return { db, service: createSubAdminService(db) };
}

const book = (service, employeeId, time) =>
  service.scheduleInspection({ requestId: "r1", employeeId, scheduledAt: at(time) }, "sub-admin-uid");

test("blocks the same employee 1 hour after another inspection", async () => {
  const { service } = setup();
  await assert.rejects(book(service, "e1", "11:00"), { status: 409 });
});

test("blocks the same employee 1 hour before another inspection", async () => {
  const { service } = setup();
  await assert.rejects(book(service, "e1", "09:00"), { status: 409 });
});

test("exactly 2 hours apart is allowed", async () => {
  const { service } = setup();
  const inspection = await book(service, "e1", "12:00");
  assert.equal(inspection.status, "scheduled");
});

test("another employee at the same time is allowed", async () => {
  const { service } = setup();
  const inspection = await book(service, "e2", "10:00");
  assert.equal(inspection.assignedEmployeeId, "e2");
});

test("cancelled and completed inspections don't block", async () => {
  const { db, service } = setup();
  db.data.siteInspections.i1.status = "cancelled";
  db.data.siteInspections.i2 = {
    assignedEmployeeId: "e1", status: "completed", scheduledAt: stamp("10:30"),
  };
  const inspection = await book(service, "e1", "10:15");
  assert.equal(inspection.status, "scheduled");
});

test("an in-progress inspection does block", async () => {
  const { db, service } = setup();
  db.data.siteInspections.i1.status = "in_progress";
  await assert.rejects(book(service, "e1", "10:30"), { status: 409 });
});

// e2 has approved leave from 2030-01-12 to 2030-01-14
const leave = (status) => ({
  leaveRequests: { L1: { employeeId: "e2", status, startDate: "2030-01-12", endDate: "2030-01-14" } },
});
const bookDay = (service, day) =>
  service.scheduleInspection(
    { requestId: "r1", employeeId: "e2", scheduledAt: `${day}T09:00:00+05:30` },
    "sub-admin-uid"
  );

test("approved leave blocks its first day", async () => {
  const { service } = setup(leave("approved"));
  await assert.rejects(bookDay(service, "2030-01-12"), { status: 409, message: /leave/ });
});

test("approved leave blocks its last day", async () => {
  const { service } = setup(leave("approved"));
  await assert.rejects(bookDay(service, "2030-01-14"), { status: 409, message: /leave/ });
});

test("the day after the leave is allowed", async () => {
  const { service } = setup(leave("approved"));
  const inspection = await bookDay(service, "2030-01-15");
  assert.equal(inspection.status, "scheduled");
});

test("pending leave doesn't block", async () => {
  const { service } = setup(leave("pending"));
  const inspection = await bookDay(service, "2030-01-13");
  assert.equal(inspection.status, "scheduled");
});

test("rejected leave doesn't block", async () => {
  const { service } = setup(leave("rejected"));
  const inspection = await bookDay(service, "2030-01-13");
  assert.equal(inspection.status, "scheduled");
});

test("leave days use Sri Lanka time (00:30 on the 12th is the 12th)", async () => {
  const { service } = setup(leave("approved"));
  await assert.rejects(
    service.scheduleInspection(
      { requestId: "r1", employeeId: "e2", scheduledAt: "2030-01-12T00:30:00+05:30" },
      "sub-admin-uid"
    ),
    { status: 409, message: /leave/ }
  );
});

test("editing an inspection doesn't clash with itself", async () => {
  const { service } = setup();
  const updated = await service.updateInspection("i1", { scheduledAt: at("10:30") });
  assert.equal(updated.scheduledAt, new Date(at("10:30")).toISOString());
});

test("editing into another inspection's time is blocked", async () => {
  const { db, service } = setup();
  db.data.siteInspections.i2 = {
    assignedEmployeeId: "e2", status: "scheduled", scheduledAt: stamp("15:00"),
  };
  await assert.rejects(
    service.updateInspection("i1", { employeeId: "e2", scheduledAt: at("14:00") }),
    { status: 409 }
  );
});
