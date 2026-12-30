// Owner: Yasasmi (Main Admin). Chemical usage report: used, received and left for each chemical (read only).
// Calls the admin API (server/src/routes/adminChemicalUsage.routes.js):
//   GET /api/admin/chemical-usage?from=&to=
// "Used" is the stock staff issue in Inventory (stock movement "consumption"). The system never guesses quantities.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { downloadCsv } from "../../components/common/csv";
import { useToast } from "../../components/common/feedback";
import "./ChemicalUsage.css";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

// "2026-12-30T06:00:00.000Z" -> "30 Dec 2026" (Sri Lanka time)
const formatDay = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" }) : "-";

// Quantities are whole numbers in stock, but show decimals if there are any
const qty = (value, unit) => `${Number(value).toLocaleString("en-LK", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;

export default function ChemicalUsage() {
  const toast = useToast();
  const [filters, setFilters] = useState({ from: "", to: "" });
  const [draft, setDraft] = useState(filters);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const params = new URLSearchParams();
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);
      try {
        setReport(await api.get(`/api/admin/chemical-usage${params.size ? `?${params}` : ""}`));
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [filters]);

  function apply(event) {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setError("The start date must be before the end date.");
      return;
    }
    setError("");
    setFilters(draft);
  }

  function setLastDays(days) {
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    const next = days === null
      ? { from: "", to: "" }
      : { from: start.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }), to: today() };
    setDraft(next);
    setError("");
    setFilters(next);
  }

  function handleDownload() {
    downloadCsv(`pci-colombo-chemical-usage-${today()}.csv`, [
      ["PCI Colombo chemical usage"],
      ["Period", report.period.from || "start", report.period.to || "today"],
      [],
      ["Chemical", "Code", "Unit", "Used", "Received", "On hand now", "Reorder level", "Finished jobs", "Last used"],
      ...report.rows.map((r) => [r.name, r.sku, r.unit, r.used, r.received, r.onHand, r.reorderLevel, r.jobs, formatDay(r.lastUsedAt)]),
    ]);
    toast.success("Chemical usage downloaded.");
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div className="cu-page">
      <p className="cu-intro">
        How much of each chemical was used and received in the period you choose, and how much is left now. Quantities come from the
        stock issued and received in <Link to="/main-admin/inventory">Inventory</Link>, so record each job's chemicals there to keep this report accurate.
      </p>
      <ErrorMessage message={error} />

      <Card>
        <form className="cu-filters" onSubmit={apply}>
          <label className="cu-field"><span>From</span><input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
          <label className="cu-field"><span>To</span><input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
          <Button type="submit" variant="secondary">Show</Button>
          <Button variant="ghost" onClick={() => setLastDays(30)}>Last 30 days</Button>
          <Button variant="ghost" onClick={() => setLastDays(null)}>All time</Button>
          <Button variant="secondary" onClick={handleDownload} disabled={!report || report.rows.length === 0}>Download CSV</Button>
        </form>
      </Card>

      {report && (
        <>
          <div className="cu-stats">
            <StatCard label="Chemicals" value={report.totals.chemicals} icon="C" tone="primary" />
            <StatCard label="Used in this period" value={report.totals.used} icon="U" tone="secondary" />
            <StatCard label="Low stock now" value={report.totals.lowStock} icon="L" tone="accent" />
            <StatCard label="Finished jobs using them" value={report.totals.jobsFinished} icon="J" tone="primary" />
          </div>

          <Card>
            {report.rows.length === 0 ? (
              <EmptyState message="No chemicals yet. Add chemicals in Inventory and they appear here." />
            ) : (
              <div className="cu-table-wrap">
                <table className="cu-table">
                  <thead>
                    <tr>
                      <th>Chemical</th>
                      <th className="cu-num">Used</th>
                      <th className="cu-num">Received</th>
                      <th className="cu-num">On hand now</th>
                      <th className="cu-num">Finished jobs</th>
                      <th>Last used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr key={row.itemId}>
                        <td>
                          <strong>{row.name}</strong>
                          <span className="cu-muted">{row.sku}{row.status === "archived" ? " | archived" : ""}</span>
                        </td>
                        <td className="cu-num">{qty(row.used, row.unit)}</td>
                        <td className="cu-num">{qty(row.received, row.unit)}</td>
                        <td className="cu-num">
                          {qty(row.onHand, row.unit)}
                          {row.low && row.status === "active" && <> <StatusBadge status="low_stock" label="Low stock" /></>}
                          <span className="cu-muted">Reorder at {qty(row.reorderLevel, row.unit)}</span>
                        </td>
                        <td className="cu-num">{row.jobs}</td>
                        <td>{formatDay(row.lastUsedAt)}</td>
                      </tr>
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
