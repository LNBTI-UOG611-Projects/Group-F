// Owner: Yasasmi (Main Admin). Invoices and payment records.
// Calls the admin API (server/src/routes/adminInvoices.routes.js):
//   GET   /api/admin/invoices[?status=]            list
//   GET   /api/admin/invoices/billable             accepted quotations with no invoice yet
//   GET   /api/admin/invoices/summary              money totals
//   GET   /api/admin/invoices/:id                  one invoice
//   POST  /api/admin/invoices/:id                  create the invoice from the accepted quotation
//   POST  /api/admin/invoices/:id/payments         record a payment
//   PATCH /api/admin/invoices/:id/void             void an unpaid invoice
// All money is worked out on the server. This page only shows it and sends what staff typed.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import StatCard from "../../components/common/StatCard";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import Invoice, { InvoiceBadge } from "../../components/common/Invoice";
import { METHOD_LABEL, formatDay, formatMoney } from "../../components/common/invoiceFormat";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./Invoices.css";

const BASE = "/api/admin/invoices";

// Today's date in Sri Lanka as "YYYY-MM-DD"
const todayInColombo = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });

const FILTERS = [
  { value: "", label: "All invoices" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partially_paid", label: "Partly paid" },
  { value: "overdue", label: "Overdue" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Voided" },
];

export function Invoices() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [billable, setBillable] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const [reloads, setReloads] = useState(0); // add 1 to load the lists again

  useEffect(() => {
    async function load() {
      try {
        const query = filter ? `?status=${encodeURIComponent(filter)}` : "";
        const [list, ready, totals] = await Promise.all([api.get(`${BASE}${query}`), api.get(`${BASE}/billable`), api.get(`${BASE}/summary`)]);
        setRows(list);
        setBillable(ready);
        setSummary(totals);
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [filter, reloads]);

  async function handleCreate(job) {
    const ok = await confirm({
      title: "Create this invoice?",
      message: `${job.customerName}, ${job.serviceName}: ${formatMoney(job.total, job.currency)}. The amounts are copied from the accepted quotation. It will be due in 14 days.`,
      confirmLabel: "Create invoice",
    });
    if (!ok) return;
    setBusyId(job.inspectionId);
    setError("");
    try {
      await api.post(`${BASE}/${encodeURIComponent(job.inspectionId)}`, {});
      toast.success("Invoice created");
      setReloads((n) => n + 1);
      navigate(`/main-admin/invoices/${job.inspectionId}`);
    } catch (err) {
      setError(err.message);
      setBusyId("");
    }
  }

  const text = search.trim().toLowerCase();
  const shown = text
    ? rows.filter((row) => [row.invoiceNumber, row.customerName, row.locationName, row.serviceName].join(" ").toLowerCase().includes(text))
    : rows;

  if (loading) return <LoadingSpinner />;

  return (
    <div className="iv-page">
      <p className="iv-intro">
        An invoice is made from a quotation the customer accepted. Record each payment when the customer pays. Online card payments are not part of this version.
      </p>
      <ErrorMessage message={error} />

      {summary && (
        <div className="iv-stats">
          <StatCard label="Money received" value={formatMoney(summary.collected)} icon="R" tone="secondary" />
          <StatCard label="Waiting to be paid" value={formatMoney(summary.outstanding)} icon="W" tone="primary" />
          <StatCard label={`Overdue (${summary.overdueCount})`} value={formatMoney(summary.overdue)} icon="O" tone="accent" />
          <StatCard label={`Invoiced (${summary.invoicedCount})`} value={formatMoney(summary.invoiced)} icon="I" tone="primary" />
        </div>
      )}

      <Card>
        <h2 className="iv-heading">Ready to invoice</h2>
        {billable.length === 0 ? (
          <EmptyState message="Nothing to invoice. A job appears here after the customer accepts its quotation." />
        ) : (
          <ul className="iv-ready">
            {billable.map((job) => (
              <li key={job.inspectionId}>
                <div>
                  <strong>{job.customerName}</strong>
                  <span className="iv-muted">{job.serviceName}, {job.locationName}</span>
                </div>
                <span className="iv-amount">{formatMoney(job.total, job.currency)}</span>
                <Button small disabled={busyId === job.inspectionId} onClick={() => handleCreate(job)}>
                  Create invoice
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="iv-filters">
          <label className="iv-field">
            <span>Search invoices</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Number, customer, place or service" />
          </label>
          <label className="iv-field">
            <span>Show</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        {shown.length === 0 ? (
          <EmptyState message={rows.length === 0 ? "No invoices here yet." : "No invoice matches your search. Try another word, or clear the search box."} />
        ) : (
          <div className="iv-table-wrap">
            <table className="iv-table">
              <thead>
                <tr>
                  <th>Invoice</th><th>Issued</th><th>Due</th><th>Customer</th><th>Service</th>
                  <th className="iv-num">Total</th><th className="iv-num">Balance</th><th>Status</th>
                  <th><span className="iv-hidden">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.inspectionId}>
                    <td><strong>{row.invoiceNumber}</strong></td>
                    <td>{formatDay(row.issueDate)}</td>
                    <td>{formatDay(row.dueDate)}</td>
                    <td>{row.customerName}</td>
                    <td>{row.serviceName}</td>
                    <td className="iv-num">{formatMoney(row.total, row.currency)}</td>
                    <td className="iv-num">{formatMoney(row.balance, row.currency)}</td>
                    <td><InvoiceBadge invoice={row} /></td>
                    <td><Link className="iv-open" to={`/main-admin/invoices/${row.inspectionId}`}>View invoice</Link></td>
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

export function InvoiceView() {
  const { inspectionId } = useParams();
  const confirm = useConfirm();
  const toast = useToast();

  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ amount: "", method: "cash", paidOn: todayInColombo(), reference: "" });
  const [fieldError, setFieldError] = useState("");
  const [voidReason, setVoidReason] = useState("");

  const url = `${BASE}/${encodeURIComponent(inspectionId)}`;

  useEffect(() => {
    api.get(url)
      .then((data) => {
        setInvoice(data);
        setForm((current) => ({ ...current, amount: data.balance > 0 ? String(data.balance) : "" }));
      })
      .catch((err) => setError(err.message));
  }, [url]);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function handlePay(event) {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!form.amount || !Number.isFinite(amount) || amount <= 0) {
      setFieldError("Enter an amount more than 0.");
      return;
    }
    if (amount > invoice.balance) {
      setFieldError(`The amount can't be more than the balance (${formatMoney(invoice.balance, invoice.currency)}).`);
      return;
    }
    setFieldError("");
    setSaving(true);
    setError("");
    try {
      const updated = await api.post(`${url}/payments`, {
        amount, method: form.method, paidOn: form.paidOn, reference: form.reference,
      });
      setInvoice(updated);
      setForm((current) => ({ ...current, amount: updated.balance > 0 ? String(updated.balance) : "", reference: "" }));
      toast.success("Payment recorded");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleVoid() {
    const ok = await confirm({
      title: "Void this invoice?",
      message: "The customer will no longer see it. A voided invoice stays on record and can't be paid.",
      confirmLabel: "Void invoice",
      tone: "danger",
    });
    if (!ok) return;
    setSaving(true);
    setError("");
    try {
      setInvoice(await api.patch(`${url}/void`, { reason: voidReason.trim() }));
      toast.success("Invoice voided");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const canPay = invoice && (invoice.status === "unpaid" || invoice.status === "partially_paid");

  return (
    <div className="iv-page">
      <p className="iv-back no-print"><Link to="/main-admin/invoices">Back to all invoices</Link></p>
      <ErrorMessage message={error} />
      {!invoice && !error && <LoadingSpinner />}
      {invoice && (
        <Invoice invoice={invoice}>
          {canPay && (
            <form className="iv-pay" onSubmit={handlePay} noValidate>
              <h2 className="iv-heading">Record a payment</h2>
              <div className="iv-pay-grid">
                <Input id="pay-amount" label={`Amount (${invoice.currency})`} type="number" inputMode="decimal" min="0" step="0.01"
                  value={form.amount} onChange={update("amount")} error={fieldError} />
                <div className="field">
                  <label htmlFor="pay-method">How the customer paid</label>
                  <select id="pay-method" value={form.method} onChange={update("method")}>
                    {Object.entries(METHOD_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <Input id="pay-date" label="Date paid" type="date" max={todayInColombo()} value={form.paidOn} onChange={update("paidOn")} />
                <Input id="pay-ref" label="Reference (optional)" maxLength={100} value={form.reference} onChange={update("reference")}
                  placeholder="Receipt or transfer number" />
              </div>
              <Button type="submit" disabled={saving}>Record payment</Button>
            </form>
          )}
          {invoice.status === "unpaid" && invoice.payments.length === 0 && (
            <div className="iv-void-row">
              <Input id="void-reason" label="Made by mistake? Say why, then void it" maxLength={200} value={voidReason}
                onChange={(event) => setVoidReason(event.target.value)} placeholder="For example: wrong quotation" />
              <Button variant="danger" small disabled={saving || voidReason.trim().length < 3} onClick={handleVoid}>
                Void this invoice
              </Button>
            </div>
          )}
        </Invoice>
      )}
    </div>
  );
}
