// Owner: Yasasmi (Main Admin). Reports page: one read-only summary of the business.
// Calls the admin API (server/src/routes/adminReports.routes.js):
//   GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD    (both dates optional)
// The date range limits the activity numbers (requests, inspections, plans, leave, reviews).
// Stock and staff numbers are always "as of now".
// "Download CSV" builds the file in the browser from the same data, so it always matches the screen.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatCard from "../../components/common/StatCard";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useToast } from "../../components/common/feedback";
import { METHOD_LABEL, formatMoney } from "../../components/common/invoiceFormat";
import "./Reports.css";

// "2026-12-31" for an <input type="date">, in the browser's local day
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const LABELS = {
  pending: "Pending", inspection_scheduled: "Inspection scheduled", inspection_completed: "Inspection completed",
  cancelled: "Cancelled", scheduled: "Scheduled", in_progress: "In progress", completed: "Completed",
  approved: "Approved", rejected: "Rejected", low: "Low", medium: "Medium", high: "High",
};
const label = (key) => LABELS[key] || key;

// A small table of "name | number" rows, with a bar so the biggest values are easy to see.
function CountTable({ title, rows, empty = "Nothing in this period." }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <Card className="rp-card">
      <h3 className="rp-title">{title}</h3>
      {rows.length === 0 || rows.every(([, n]) => n === 0) ? (
        <p className="text-muted rp-empty">{empty}</p>
      ) : (
        <ul className="rp-rows">
          {rows.map(([name, n]) => (
            <li key={name} className="rp-row">
              <span className="rp-name">{name}</span>
              <span className="rp-bar" aria-hidden="true"><span style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="rp-num">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// The report as rows of cells, for the CSV file
function toCsvRows(r) {
  const rows = [["PCI Colombo management report"], ["Period", r.period.from || "start", r.period.to || "today"], ["Created", r.generatedAt], []];
  const section = (title, entries) => { rows.push([title]); entries.forEach((e) => rows.push(e)); rows.push([]); };
  section("Service requests", [["Total", r.requests.total], ...Object.entries(r.requests.byStatus).map(([k, v]) => [label(k), v])]);
  section("Requests by service", Object.entries(r.requests.byService));
  section("Requests by pest", Object.entries(r.requests.byPest));
  section("Inspections", [["Total", r.inspections.total], ...Object.entries(r.inspections.byStatus).map(([k, v]) => [label(k), v])]);
  section("Severity found (completed inspections)", Object.entries(r.inspections.bySeverity).map(([k, v]) => [label(k), v]));
  section("Treatment plans", [["Plans sent", r.treatments.plansSent], ["Accepted", r.treatments.accepted], ["Declined", r.treatments.declined], ["Waiting for customer", r.treatments.waitingForCustomer], ["Treatments completed", r.treatments.completed]]);
  section("Income (LKR)", [["Invoiced", r.income.invoiced], ["Invoices issued", r.income.invoicedCount], ["Money received", r.income.collected], ["Waiting to be paid now", r.income.outstanding], ["Overdue now", r.income.overdue]]);
  section("Money received by method (LKR)", Object.entries(r.income.collectedByMethod).map(([k, v]) => [METHOD_LABEL[k] || k, v]));
  section("Leave requests", [["Total", r.leave.total], ...Object.entries(r.leave.byStatus).map(([k, v]) => [label(k), v])]);
  section("Staff workload (inspections)", [["Employee", "Assigned", "Completed"], ...r.workload.map((w) => [w.employee, w.assigned, w.completed])]);
  section("Customer reviews", [["Total", r.reviews.total], ["Published", r.reviews.published], ["Waiting", r.reviews.waiting], ["Hidden", r.reviews.hidden], ["Average rating", r.reviews.averageRating ?? "-"]]);
  section("Inventory now", [["Items", r.inventory.items], ["Chemicals", r.inventory.chemicals], ["Approved chemicals", r.inventory.approvedChemicals], ["Chemicals waiting for review", r.inventory.waitingForReview]]);
  section("Low stock now", [["Item", "On hand", "Reorder level", "Unit"], ...r.inventory.lowStock.map((i) => [i.name, i.quantityOnHand, i.reorderLevel, i.unit])]);
  return rows;
}

// A cell that starts with = + - @ could run as a formula in Excel; a leading ' makes it plain text.
function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+@]/.test(text) || (/^-/.test(text) && Number.isNaN(Number(text)))) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function Reports() {
  const toast = useToast();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // READ: the report for a period (empty dates = all time). Used by the buttons.
  function load(f, t) {
    setLoading(true);
    setError("");
    const query = new URLSearchParams();
    if (f) query.set("from", f);
    if (t) query.set("to", t);
    api.get(`/api/admin/reports${query.toString() ? `?${query}` : ""}`)
      .then(setReport)
      .catch((err) => setError(err.message || "Could not load the report."))
      .finally(() => setLoading(false));
  }

  // First visit: all time
  useEffect(() => {
    api.get("/api/admin/reports")
      .then(setReport)
      .catch((err) => setError(err.message || "Could not load the report."))
      .finally(() => setLoading(false));
  }, []);

  function applyRange(e) {
    e.preventDefault();
    if (from && to && from > to) { setError("The start date must be before the end date."); return; }
    load(from, to);
  }

  // Quick ranges
  function setRange(days) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    const f = days === null ? "" : isoDay(start);
    const t = days === null ? "" : isoDay(end);
    setFrom(f); setTo(t); load(f, t);
  }

  function downloadCsv() {
    const text = toCsvRows(report).map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `pci-colombo-report-${isoDay(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded.");
  }

  const periodText = report
    ? report.period.from || report.period.to
      ? `${report.period.from || "the start"} to ${report.period.to || "today"}`
      : "All time"
    : "";

  return (
    <div className="rp-page">
      <Card>
        <h2>Reports</h2>
        <p className="text-muted rp-intro">
          A summary of requests, inspections, treatments, leave and reviews. Choose a period to limit the activity numbers.
          Stock and staff numbers always show how things are now.
        </p>
        <form className="rp-filter no-print" onSubmit={applyRange}>
          <label>From <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
          <Button type="submit">Show report</Button>
          <Button type="button" variant="secondary" onClick={() => setRange(30)}>Last 30 days</Button>
          <Button type="button" variant="secondary" onClick={() => setRange(null)}>All time</Button>
        </form>
        {report && !loading && (
          <div className="rp-actions no-print">
            <Button variant="secondary" onClick={downloadCsv}>Download CSV</Button>
            <Button variant="secondary" onClick={() => window.print()}>Print</Button>
          </div>
        )}
      </Card>

      <ErrorMessage message={error} />
      {loading && <LoadingSpinner />}

      {report && !loading && (
        <>
          <p className="rp-period">Period: <strong>{periodText}</strong></p>
          <div className="rp-stats">
            <StatCard label="Service requests" value={report.requests.total} icon="R" tone="primary" />
            <StatCard label="Inspections" value={report.inspections.total} icon="I" tone="accent" />
            <StatCard label="Treatments completed" value={report.treatments.completed} icon="T" tone="secondary" />
            <StatCard label="Average rating" value={report.reviews.averageRating ?? "-"} icon="★" tone="accent" />
          </div>

          <div className="rp-grid">
            <CountTable title="Requests by status" rows={Object.entries(report.requests.byStatus).map(([k, v]) => [label(k), v])} />
            <CountTable title="Requests by service" rows={Object.entries(report.requests.byService)} />
            <CountTable title="Requests by pest" rows={Object.entries(report.requests.byPest)} />
            <CountTable title="Inspections by status" rows={Object.entries(report.inspections.byStatus).map(([k, v]) => [label(k), v])} />
            <CountTable title="Severity found" rows={Object.entries(report.inspections.bySeverity).map(([k, v]) => [label(k), v])} empty="No completed inspections in this period." />
            <CountTable
              title="Treatment plans"
              rows={[["Plans sent", report.treatments.plansSent], ["Accepted", report.treatments.accepted], ["Declined", report.treatments.declined], ["Waiting for customer", report.treatments.waitingForCustomer], ["Completed", report.treatments.completed]]}
            />
            <Card className="rp-card">
              <h3 className="rp-title">Income</h3>
              <dl className="rp-income">
                <div><dt>Invoiced ({report.income.invoicedCount})</dt><dd>{formatMoney(report.income.invoiced)}</dd></div>
                <div><dt>Money received</dt><dd>{formatMoney(report.income.collected)}</dd></div>
                {Object.entries(report.income.collectedByMethod).filter(([, v]) => v > 0).map(([k, v]) => (
                  <div key={k} className="rp-income-sub"><dt>{METHOD_LABEL[k] || k}</dt><dd>{formatMoney(v)}</dd></div>
                ))}
                <div><dt>Waiting to be paid now ({report.income.outstandingCount})</dt><dd>{formatMoney(report.income.outstanding)}</dd></div>
                <div><dt>Overdue now ({report.income.overdueCount})</dt><dd>{formatMoney(report.income.overdue)}</dd></div>
              </dl>
            </Card>
            <CountTable title="Leave requests" rows={Object.entries(report.leave.byStatus).map(([k, v]) => [label(k), v])} />
            <CountTable
              title="Customer reviews"
              rows={[["Published", report.reviews.published], ["Waiting", report.reviews.waiting], ["Hidden", report.reviews.hidden]]}
            />
          </div>

          <Card className="rp-card">
            <h3 className="rp-title">Staff workload (inspections)</h3>
            {report.workload.length === 0 ? (
              <EmptyState message="No inspections in this period." />
            ) : (
              <div className="rp-table-wrap">
                <table className="rp-table">
                  <thead><tr><th>Employee</th><th>Assigned</th><th>Completed</th></tr></thead>
                  <tbody>
                    {report.workload.map((w) => (
                      <tr key={w.employee}><td>{w.employee}</td><td>{w.assigned}</td><td>{w.completed}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="rp-card">
            <h3 className="rp-title">Low stock now</h3>
            <p className="text-muted rp-empty">
              {report.inventory.items} items, {report.inventory.approvedChemicals} of {report.inventory.chemicals} chemicals approved
              {report.inventory.waitingForReview ? `, ${report.inventory.waitingForReview} waiting for review` : ""}.
            </p>
            {report.inventory.lowStock.length === 0 ? (
              <EmptyState message="No item is at or below its reorder level." />
            ) : (
              <div className="rp-table-wrap">
                <table className="rp-table">
                  <thead><tr><th>Item</th><th>On hand</th><th>Reorder level</th></tr></thead>
                  <tbody>
                    {report.inventory.lowStock.map((i) => (
                      <tr key={i.id}><td>{i.name}</td><td>{i.quantityOnHand} {i.unit}</td><td>{i.reorderLevel} {i.unit}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export default Reports;
