// Owner: Yasasmi. "My privacy" for every signed-in role (/my-privacy):
//   - which version of the privacy policy I accepted
//   - download a copy of my data (GET /api/privacy/my-data, saved as a file)
//   - send a request: a copy, a correction, or deleting my account (POST /api/privacy/requests)
//   - the requests I sent and the answers (GET /api/privacy/requests)
// The server always uses the person who is signed in; nothing here sends an id.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api, apiRequest } from "../../services/api";
import { ROLE_HOME } from "../../config/roles";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { downloadJson } from "../../components/common/download";
import { useToast, useConfirm } from "../../components/common/feedback";
import { requestLabel, formatDay } from "./privacyFormat";
import "./MyPrivacy.css";

const TYPES = [
  { value: "copy", label: "A copy of my data", help: "You can also download it right now, above." },
  { value: "correction", label: "Correct something that is wrong", help: "Tell us what is wrong and what it should say." },
  { value: "deletion", label: "Delete my account", help: "We close your account. Invoices and service reports must be kept." },
];

export default function MyPrivacy() {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [consent, setConsent] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("correction");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([api.get("/api/privacy/consent"), api.get("/api/privacy/requests")]);
      setConsent(c);
      setRequests(r);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    // the first load runs after the page is shown
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function handleDownload() {
    setBusy(true);
    try {
      const data = await api.get("/api/privacy/my-data");
      downloadJson(`my-pci-colombo-data-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" })}.json`, data);
      toast.success("Your data was downloaded.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept() {
    setBusy(true);
    try {
      setConsent(await apiRequest("/api/privacy/consent", { method: "PUT", body: { accept: true } }));
      toast.success("Thank you. Your choice was saved.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (type !== "copy" && note.trim().length < 5) {
      setFormError("Please write what we should correct or delete (at least 5 characters).");
      return;
    }
    setFormError("");
    if (type === "deletion") {
      const ok = await confirm({
        title: "Ask us to delete your account?",
        message: "We will close your account after we read your request. You will not be able to sign in again. Invoices and service reports are kept.",
        confirmLabel: "Send request",
        tone: "danger",
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await api.post("/api/privacy/requests", { type, note });
      toast.success("Request sent. We will answer inside the app and by email.");
      setNote("");
      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const chosen = TYPES.find((item) => item.value === type);

  return (
    <div className="mp">
      <header className="mp-bar">
        <p className="mp-title">My privacy</p>
        <Link to={ROLE_HOME[user?.role] || "/"} className="mp-back">Back to my dashboard</Link>
      </header>

      <main className="mp-main">
        {loading ? <LoadingSpinner /> : (
          <>
            <ErrorMessage message={error} />

            <Card title="Privacy policy">
              {consent && (
                <p className="mp-line">
                  {consent.needsAccept
                    ? "You have not accepted the current privacy policy yet."
                    : `You accepted the privacy policy dated ${formatDay(consent.acceptedVersion)} on ${formatDay(consent.acceptedAt)}.`}
                </p>
              )}
              <p className="mp-line"><Link to="/privacy">Read the privacy policy</Link> (opens a new page).</p>
              {consent?.needsAccept && user?.role === "customer" && (
                <Button onClick={handleAccept} disabled={busy}>I have read it and I accept</Button>
              )}
            </Card>

            <Card title="Download my data">
              <p className="mp-line">Get a file with the personal data we keep about you: your account, places, requests, quotations, invoices and messages. Photos are not included.</p>
              <Button variant="secondary" onClick={handleDownload} disabled={busy}>Download my data</Button>
            </Card>

            <Card title="Ask us">
              <form onSubmit={handleSubmit} noValidate>
                <fieldset className="mp-types">
                  <legend>What do you need?</legend>
                  {TYPES.map((item) => (
                    <label key={item.value} className="mp-type">
                      <input type="radio" name="type" value={item.value} checked={type === item.value} onChange={() => setType(item.value)} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </fieldset>
                <p className="mp-help">{chosen.help}</p>
                <div className="field">
                  <label htmlFor="mp-note">{type === "copy" ? "Message (optional)" : "What should we know?"}</label>
                  <textarea id="mp-note" rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={formError ? "true" : undefined} />
                  <p className="mp-count">{note.length} of 500</p>
                  {formError && <p className="field-error" role="alert">{formError}</p>}
                </div>
                <Button type="submit" disabled={busy}>Send request</Button>
              </form>
            </Card>

            <Card title="My requests">
              {requests.length === 0 ? (
                <EmptyState message="You have not sent any request." />
              ) : (
                <ul className="mp-list">
                  {requests.map((item) => (
                    <li key={item.id}>
                      <div className="mp-row">
                        <strong>{requestLabel(item.type)}</strong>
                        <StatusBadge status={item.status === "open" ? "pending" : item.status} label={item.status === "open" ? "Waiting" : undefined} />
                      </div>
                      <p className="mp-meta">Sent {formatDay(item.createdAt)}{item.status === "open" ? `. We aim to answer by ${formatDay(item.dueBy)}.` : `. Answered ${formatDay(item.decidedAt)}.`}</p>
                      {item.note && <p className="mp-note">You wrote: {item.note}</p>}
                      {item.response && <p className="mp-answer">Our answer: {item.response}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
