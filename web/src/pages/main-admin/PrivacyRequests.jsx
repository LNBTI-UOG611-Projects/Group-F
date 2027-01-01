// Owner: Yasasmi (Main Admin). Privacy requests from customers and staff: a copy of their data, a correction,
// or closing their account. Calls (server/src/routes/adminPrivacy.routes.js):
//   GET   /api/admin/privacy-requests?status=open|completed|rejected
//   PATCH /api/admin/privacy-requests/:id     { status: "completed" | "rejected", response }
// The Main Admin does the work first (for a correction, edit the record; for closing an account, archive the
// person in Users; invoices and service reports stay), then answers here. The person is told in the app and by email.
import { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import { ROLE_LABELS } from "../../config/roles";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useToast } from "../../components/common/feedback";
import { requestLabel, formatDay } from "../common/privacyFormat";
import "./PrivacyRequests.css";

const FILTERS = [
  { value: "open", label: "Waiting" },
  { value: "completed", label: "Done" },
  { value: "rejected", label: "Refused" },
  { value: "", label: "All" },
];

const WHAT_TO_DO = {
  copy: "Ask the person to use Download my data under My privacy, or send them the file.",
  correction: "Change the record the person describes (a customer's phone number, for example), then answer here.",
  deletion: "Archive the person in Users so they cannot sign in. Invoices and service reports must stay. Then answer here.",
};

export default function PrivacyRequests() {
  const toast = useToast();
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [answering, setAnswering] = useState(null); // { id, decision }
  const [response, setResponse] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    async function load() {
      try {
        setRows(await api.get(`/api/admin/privacy-requests${status ? `?status=${status}` : ""}`));
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [status, reloads]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);

  function startAnswer(id, decision) {
    setAnswering({ id, decision });
    setResponse("");
    setFormError("");
  }

  async function send(event) {
    event.preventDefault();
    if (response.trim().length < 3) {
      setFormError("Write a short answer for the person (at least 3 characters).");
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/api/admin/privacy-requests/${encodeURIComponent(answering.id)}`, { status: answering.decision, response });
      toast.success("Answer sent.");
      setAnswering(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div className="pr-page">
      <p className="pr-intro">
        People can ask for a copy of their data, a correction, or to close their account. Our target is to answer within 14 days.
        Do what they ask first, then answer here. They are told in the app and by email.
      </p>
      <ErrorMessage message={error} />

      <Card>
        <div className="pr-filters" role="group" aria-label="Show requests">
          {FILTERS.map((item) => (
            <button key={item.label} type="button" className={`pr-chip${status === item.value ? " is-on" : ""}`} aria-pressed={status === item.value} onClick={() => setStatus(item.value)}>
              {item.label}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <EmptyState message={status === "open" ? "No waiting requests. New ones appear here and in your bell." : "No requests to show."} />
        ) : (
          <ul className="pr-list">
            {rows.map((row) => (
              <li key={row.id}>
                <div className="pr-row">
                  <div>
                    <strong>{requestLabel(row.type)}</strong>
                    <span className="pr-muted">{row.name || row.email} ({ROLE_LABELS[row.role] || row.role}) · {row.email}</span>
                  </div>
                  <div className="pr-badges">
                    {row.late && <StatusBadge status="overdue" label="Late" />}
                    <StatusBadge status={row.status === "open" ? "pending" : row.status} label={row.status === "open" ? "Waiting" : row.status === "rejected" ? "Refused" : undefined} />
                  </div>
                </div>
                <p className="pr-muted">Sent {formatDay(row.createdAt)}. {row.status === "open" ? `Answer by ${formatDay(row.dueBy)}.` : `Answered ${formatDay(row.decidedAt)}.`}</p>
                {row.note && <p className="pr-note">They wrote: {row.note}</p>}
                {row.response && <p className="pr-answer">Answer: {row.response}</p>}

                {row.status === "open" && answering?.id !== row.id && (
                  <>
                    <p className="pr-hint">{WHAT_TO_DO[row.type]}</p>
                    <div className="pr-actions">
                      <Button small onClick={() => startAnswer(row.id, "completed")}>Mark as done</Button>
                      <Button small variant="secondary" onClick={() => startAnswer(row.id, "rejected")}>Refuse</Button>
                    </div>
                  </>
                )}
                {answering?.id === row.id && (
                  <form className="pr-form" onSubmit={send} noValidate>
                    <div className="field">
                      <label htmlFor={`pr-answer-${row.id}`}>{answering.decision === "completed" ? "What did you do? (the person reads this)" : "Why can't we do it? (the person reads this)"}</label>
                      <textarea id={`pr-answer-${row.id}`} rows={3} maxLength={500} value={response} onChange={(e) => setResponse(e.target.value)} aria-invalid={formError ? "true" : undefined} autoFocus />
                      {formError && <p className="field-error" role="alert">{formError}</p>}
                    </div>
                    <div className="pr-actions">
                      <Button type="submit" small disabled={busy}>Send answer</Button>
                      <Button small variant="ghost" onClick={() => setAnswering(null)} disabled={busy}>Cancel</Button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
