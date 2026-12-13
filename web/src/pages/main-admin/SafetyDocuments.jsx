// Owner: Yasasmi (Main Admin). Safety Documents page.
// Keeps the company's licences, chemical registrations, safety data sheets and certificates,
// shows which ones are expired or expire soon, and lets the Main Admin verify or reject them.
// Calls the admin API (server/src/routes/adminDocuments.routes.js):
//   GET   /api/admin/compliance-documents                  list (with expiryState, daysToExpiry)
//   POST  /api/admin/compliance-documents                  add
//   PATCH /api/admin/compliance-documents/:id              edit
//   PATCH /api/admin/compliance-documents/:id/verify | reject | archive | restore
//   GET   /api/admin/inventory                             items for the "Related item" list
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./SafetyDocuments.css";

const BASE = "/api/admin/compliance-documents";

// Codes stored in the database -> words shown on screen
const TYPE_LABELS = {
  company_license: "Company licence",
  chemical_registration: "Chemical registration",
  safety_data_sheet: "Safety data sheet",
  certificate: "Certificate",
  other: "Other",
};

// Verification status -> [badge colour, label]. StatusBadge picks the colour from the code we pass.
const VERIFICATION = {
  pending: ["pending", "Needs review"],
  verified: ["approved", "Verified"],
  rejected: ["rejected", "Rejected"],
};

// Filter buttons. Each one says which documents it shows.
const FILTERS = [
  { key: "active", label: "All active", test: (d) => d.status === "active" },
  { key: "review", label: "Needs review", test: (d) => d.status === "active" && d.verificationStatus === "pending" },
  { key: "expiry", label: "Expiring / expired", test: (d) => d.status === "active" && ["expiring_soon", "expired"].includes(d.expiryState) },
  { key: "archived", label: "Archived", test: (d) => d.status === "archived" },
];

const EMPTY_FORM = {
  title: "", documentType: "company_license", referenceNumber: "", issuer: "",
  issuedAt: "", expiresAt: "", relatedItemId: "", visibleToCustomer: false,
};

// Fields whose change sends a verified document back to "Needs review" (same rule as the server)
const DETAIL_FIELDS = ["title", "documentType", "referenceNumber", "issuer", "issuedAt", "expiresAt", "relatedItemId"];

// "2026-12-31" -> "31 Dec 2026"
function formatDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Small coloured note next to the expiry date
function ExpiryNote({ doc }) {
  if (doc.expiryState === "expired") {
    return <StatusBadge status="rejected" label={`Expired ${-doc.daysToExpiry} day${doc.daysToExpiry === -1 ? "" : "s"} ago`} />;
  }
  if (doc.expiryState === "expiring_soon") {
    const label = doc.daysToExpiry === 0 ? "Expires today" : `Expires in ${doc.daysToExpiry} day${doc.daysToExpiry === 1 ? "" : "s"}`;
    return <StatusBadge status="pending" label={label} />;
  }
  return null;
}

function SafetyDocuments() {
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner

  const [documents, setDocuments] = useState([]);
  const [items, setItems] = useState([]); // inventory items for the "Related item" list
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // the document being edited, or null when adding
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // READ: documents and inventory items, loaded together once
  useEffect(() => {
    Promise.all([api.get(BASE), api.get("/api/admin/inventory").catch(() => [])])
      .then(([docs, inventory]) => {
        setDocuments(docs);
        setItems(inventory);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const currentFilter = FILTERS.find((f) => f.key === filter);
  const shown = documents.filter(currentFilter.test);
  const active = documents.filter((d) => d.status === "active");
  const expiredCount = active.filter((d) => d.expiryState === "expired").length;
  const soonCount = active.filter((d) => d.expiryState === "expiring_soon").length;

  // Replace one document in the list with the version the server sent back
  const replace = (saved) => setDocuments((list) => list.map((d) => (d.id === saved.id ? saved : d)));

  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(doc) {
    setEditing(doc);
    setForm({
      title: doc.title,
      documentType: doc.documentType,
      referenceNumber: doc.referenceNumber || "",
      issuer: doc.issuer || "",
      issuedAt: doc.issuedAt || "",
      expiresAt: doc.expiresAt || "",
      relatedItemId: doc.relatedItemId || "",
      visibleToCustomer: Boolean(doc.visibleToCustomer),
    });
    setFormError("");
    setFormOpen(true);
  }

  // CREATE or UPDATE
  async function handleSave(event) {
    event.preventDefault();
    if (form.title.trim().length < 2) return setFormError("Title must be at least 2 characters.");
    if (form.issuedAt && form.expiresAt && form.expiresAt < form.issuedAt) {
      return setFormError("Expiry date can't be before the issue date.");
    }

    // Empty boxes are sent as "" and the server stores them as empty / null
    const body = { ...form, title: form.title.trim() };

    // Editing a verified document's details sends it back for review: ask first
    if (editing && editing.verificationStatus === "verified") {
      const detailsChanged = DETAIL_FIELDS.some((key) => (body[key] || "") !== (editing[key] || ""));
      if (detailsChanged) {
        const ok = await confirm({
          title: "Send back for review?",
          message: `"${editing.title}" is verified. Changing its details will mark it as "Needs review" until you verify it again.`,
          confirmLabel: "Save changes",
        });
        if (!ok) return;
      }
    }

    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        const saved = await api.patch(`${BASE}/${editing.id}`, body);
        replace(saved);
        toast.success(`"${saved.title}" updated`);
      } else {
        const saved = await api.post(BASE, body);
        setDocuments((list) => [saved, ...list]);
        setFilter("active");
        toast.success(`"${saved.title}" added. Verify it after checking the real document.`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err.message); // e.g. "Expiry date must be a date like 2026-12-31"
    } finally {
      setSaving(false);
    }
  }

  // VERIFY / REJECT / ARCHIVE / RESTORE: ask first (restore doesn't need it), then call the server
  const ACTIONS = {
    verify: {
      ask: (doc) => ({
        title: "Verify this document?",
        message: `Only verify "${doc.title}" after checking the real document${doc.referenceNumber ? ` (ref. ${doc.referenceNumber})` : ""}.`,
        confirmLabel: "Verify",
      }),
      done: "verified",
    },
    reject: {
      ask: (doc) => ({
        title: "Reject this document?",
        message: `"${doc.title}" will be marked as rejected. You can edit it and verify it later.`,
        confirmLabel: "Reject",
        tone: "danger",
      }),
      done: "rejected",
    },
    archive: {
      ask: (doc) => ({
        title: "Archive this document?",
        message: `"${doc.title}" will move to Archived. You can restore it later.`,
        confirmLabel: "Archive",
        tone: "danger",
      }),
      done: "archived",
    },
    restore: { ask: null, done: "restored" },
  };

  async function runAction(doc, action) {
    const { ask, done } = ACTIONS[action];
    if (ask && !(await confirm(ask(doc)))) return;

    setError("");
    try {
      const saved = await api.patch(`${BASE}/${doc.id}/${action}`);
      replace(saved);
      toast.success(`"${doc.title}" ${done}`);
    } catch (err) {
      setError(err.message); // e.g. "An expired document can't be verified..."
    }
  }

  return (
    <Card title="Safety Documents" actions={!formOpen && <Button onClick={openAdd}>Add document</Button>}>
      <p className="text-muted docs-intro">
        Company licences, chemical registrations, safety data sheets and certificates.
        Verify each one only after checking the real document.
      </p>

      {(expiredCount > 0 || soonCount > 0) && (
        <p className="docs-alert" role="status">
          {expiredCount > 0 && `${expiredCount} expired`}
          {expiredCount > 0 && soonCount > 0 && " · "}
          {soonCount > 0 && `${soonCount} expiring within 30 days`}
          {" "}– renew {expiredCount + soonCount === 1 ? "it" : "them"} soon.
        </p>
      )}

      {formOpen && (
        <form className="docs-form" onSubmit={handleSave}>
          <h3>{editing ? "Edit document" : "New document"}</h3>
          <div className="docs-form-grid">
            <Input id="doc-title" label="Title" value={form.title} onChange={update("title")} maxLength={120} autoFocus
              placeholder="e.g. Pesticide registration – Demo Gel" />
            <div className="field">
              <label htmlFor="doc-type">Type</label>
              <select id="doc-type" value={form.documentType} onChange={update("documentType")}>
                {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <Input id="doc-ref" label="Reference number (optional)" value={form.referenceNumber} onChange={update("referenceNumber")} maxLength={60} />
            <Input id="doc-issuer" label="Issued by (optional)" value={form.issuer} onChange={update("issuer")} maxLength={100} />
            <Input id="doc-issued" label="Issue date (optional)" type="date" value={form.issuedAt} onChange={update("issuedAt")} />
            <Input id="doc-expires" label="Expiry date (optional)" type="date" value={form.expiresAt} onChange={update("expiresAt")} />
            <div className="field">
              <label htmlFor="doc-item">Related inventory item (optional)</label>
              <select id="doc-item" value={form.relatedItemId} onChange={update("relatedItemId")}>
                <option value="">None</option>
                {items
                  .filter((i) => i.status === "active" || i.id === form.relatedItemId)
                  .map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
            </div>
          </div>
          <label className="docs-check">
            <input type="checkbox" checked={form.visibleToCustomer}
              onChange={(e) => setForm({ ...form, visibleToCustomer: e.target.checked })} />
            Customers may see this document (only while it is verified and not expired)
          </label>
          {editing?.verificationStatus === "verified" && (
            <p className="text-muted">Changing the details of a verified document sends it back to "Needs review".</p>
          )}
          <ErrorMessage message={formError} />
          <div className="docs-form-actions">
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Add document"}</Button>
            <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
          </div>
        </form>
      )}

      <div className="docs-filters" role="tablist">
        {FILTERS.map((f) => (
          <Button key={f.key} small variant={f.key === filter ? "primary" : "secondary"}
            role="tab" aria-selected={f.key === filter} onClick={() => setFilter(f.key)}>
            {f.label} ({documents.filter(f.test).length})
          </Button>
        ))}
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : shown.length === 0 ? (
        !error && (
          <EmptyState message={filter === "active" ? "No documents yet – add your company licence first." : "No documents in this group."} />
        )
      ) : (
        <div className="table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                <th>Document</th>
                <th>Issued by</th>
                <th>Related item</th>
                <th>Expires</th>
                <th>Verification</th>
                <th>Customers</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((doc) => {
                const [tone, label] = VERIFICATION[doc.verificationStatus] || ["pending", doc.verificationStatus];
                return (
                  <tr key={doc.id}>
                    <td>
                      <span className="docs-title">{doc.title}</span>
                      <span className="text-muted docs-sub">
                        {TYPE_LABELS[doc.documentType] || doc.documentType}
                        {doc.referenceNumber && ` · Ref. ${doc.referenceNumber}`}
                      </span>
                    </td>
                    <td>{doc.issuer || "-"}</td>
                    <td>{doc.relatedItemName || "-"}</td>
                    <td>
                      <span className="docs-date">{formatDate(doc.expiresAt)}</span>
                      <ExpiryNote doc={doc} />
                    </td>
                    <td>
                      {doc.status === "archived" ? <StatusBadge status="archived" /> : <StatusBadge status={tone} label={label} />}
                    </td>
                    <td>{doc.visibleToCustomer ? "Yes" : "No"}</td>
                    <td>
                      <div className="docs-actions">
                        {doc.status === "active" ? (
                          <>
                            <Button variant="ghost" small onClick={() => openEdit(doc)}>Edit</Button>
                            {doc.verificationStatus !== "verified" && doc.expiryState !== "expired" && (
                              <Button variant="ghost" small onClick={() => runAction(doc, "verify")}>Verify</Button>
                            )}
                            {doc.verificationStatus === "pending" && (
                              <Button variant="ghost" small onClick={() => runAction(doc, "reject")}>Reject</Button>
                            )}
                            <Button variant="ghost" small onClick={() => runAction(doc, "archive")}>Archive</Button>
                          </>
                        ) : (
                          <Button variant="ghost" small onClick={() => runAction(doc, "restore")}>Restore</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default SafetyDocuments;
