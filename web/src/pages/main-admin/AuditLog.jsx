// Owner: Yasasmi (Main Admin). Audit log: who changed what, and when (read only).
// Calls the admin API (server/src/routes/adminAuditLog.routes.js):
//   GET /api/admin/audit-log?from=&to=&role=      newest first (the text search is done here in the page)
// The server writes the records by itself (server/src/middleware/auditLog.js). Nothing can be edited here.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { ROLE_LABELS } from "../../config/roles";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { downloadCsv } from "../../components/common/csv";
import { useToast } from "../../components/common/feedback";
import "./AuditLog.css";

// "2026-12-30T06:00:00.000Z" -> "30 Dec 2026, 11:30 am" (Sri Lanka time)
function formatWhen(iso) {
  return iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Colombo" })
    : "-";
}

export default function AuditLog() {
  const toast = useToast();
  const [filters, setFilters] = useState({ from: "", to: "", role: "" }); // what the lists below were loaded with
  const [draft, setDraft] = useState(filters);                            // what the boxes show now
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const params = new URLSearchParams();
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);
      if (filters.role) params.set("role", filters.role);
      try {
        setResult(await api.get(`/api/admin/audit-log${params.size ? `?${params}` : ""}`));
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

  const update = (key) => (event) => setDraft((current) => ({ ...current, [key]: event.target.value }));
  const text = search.trim().toLowerCase();
  const entries = (result?.entries || []).filter(
    (entry) => !text || [entry.actorEmail, ROLE_LABELS[entry.actorRole], entry.action, entry.targetId].join(" ").toLowerCase().includes(text)
  );

  function handleDownload() {
    downloadCsv(`pci-colombo-audit-log-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" })}.csv`, [
      ["When (Sri Lanka time)", "Who", "Role", "What", "Item"],
      ...entries.map((e) => [formatWhen(e.at), e.actorEmail, ROLE_LABELS[e.actorRole] || e.actorRole, e.action, e.targetId || ""]),
    ]);
    toast.success("Audit log downloaded.");
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div className="al-page">
      <p className="al-intro">
        Every change made by a signed-in person is recorded here: who did it, what it was and when. Just looking at a page is not recorded.
        Passwords, codes and what was typed into forms are never saved in this log, and it cannot be edited.
      </p>
      <ErrorMessage message={error} />

      <Card>
        <form className="al-filters" onSubmit={apply}>
          <label className="al-field"><span>From</span><input type="date" value={draft.from} onChange={update("from")} /></label>
          <label className="al-field"><span>To</span><input type="date" value={draft.to} onChange={update("to")} /></label>
          <label className="al-field">
            <span>Role</span>
            <select value={draft.role} onChange={update("role")}>
              <option value="">Everyone</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <Button type="submit" variant="secondary">Show</Button>
        </form>

        <div className="al-bar">
          <label className="al-field al-search">
            <span>Search these changes</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Email, role, what was done or item" />
          </label>
          <Button variant="secondary" onClick={handleDownload} disabled={entries.length === 0}>Download CSV</Button>
        </div>

        {result && result.total > result.shown && (
          <p className="al-note" role="status">Showing the newest {result.shown} of {result.total} changes. Choose dates to see the others.</p>
        )}

        {entries.length === 0 ? (
          <EmptyState
            message={result?.total ? "No change matches your search. Try another word, or clear the search box." : "No changes recorded for these dates. Changes appear here as soon as someone saves something."}
          />
        ) : (
          <div className="al-table-wrap">
            <table className="al-table">
              <thead>
                <tr><th>When</th><th>Who</th><th>What</th><th>Item</th></tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="al-when">{formatWhen(entry.at)}</td>
                    <td>{entry.actorEmail}<span className="al-muted">{ROLE_LABELS[entry.actorRole] || entry.actorRole}</span></td>
                    <td>{entry.action}</td>
                    <td className="al-id">{entry.targetId || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
