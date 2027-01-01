// Owner: Sunera (Sub Admin). One printable invoice, with the "Record a payment" form.
// Calls:
//   GET  /api/sub-admin/invoices/:inspectionId            the invoice
//   POST /api/sub-admin/invoices/:inspectionId/payments   { amount, method, paidOn, reference }
// The server works out the new balance and status. Only the Main Admin can void an invoice.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import Invoice from "../../components/common/Invoice";
import { METHOD_LABEL, formatDay, formatMoney } from "../../components/common/invoiceFormat";
import { useConfirm, useToast } from "../../components/common/feedback";
import { colomboToday } from "./format";
import "./subAdmin.css";

function InvoicePage() {
  const { inspectionId } = useParams();
  const confirm = useConfirm();
  const toast = useToast();
  const url = `/api/sub-admin/invoices/${inspectionId}`;

  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState("");

  // Payment form
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [paidOn, setPaidOn] = useState(colomboToday());
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await api.get(url);
        if (!ignore) {
          setInvoice(data);
          setAmount(String(data.balance)); // most customers pay everything at once
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [url]);

  async function handlePayment(event) {
    event.preventDefault();
    setFormError("");

    // Quick checks here; the server checks everything again
    const value = Number(amount);
    if (!(value > 0)) return setFormError("Enter an amount above 0.");
    if (value > invoice.balance) {
      return setFormError(`The amount can't be more than the balance (${formatMoney(invoice.balance)}).`);
    }
    if (!paidOn) return setFormError("Choose the date the customer paid.");

    // A saved payment can't be changed or deleted, so ask first
    const ok = await confirm({
      title: "Record this payment?",
      message: `${formatMoney(value)}, ${METHOD_LABEL[method]}, paid on ${formatDay(paidOn)}. A recorded payment can't be changed or deleted.`,
      confirmLabel: "Record payment",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const updated = await api.post(`${url}/payments`, { amount: value, method, paidOn, reference });
      setInvoice(updated);
      setAmount(String(updated.balance));
      setReference("");
      toast.success(updated.status === "paid" ? "Payment recorded. The invoice is fully paid." : "Payment recorded");
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const canPay = invoice?.status === "unpaid" || invoice?.status === "partially_paid";

  return (
    <div className="sa-stack">
      {/* "no-print" keeps this link off the printed invoice */}
      <Link className="sa-link sa-back no-print" to="/sub-admin/invoices">
        ← Back to invoices
      </Link>
      <ErrorMessage message={error} />
      {!invoice && !error && <LoadingSpinner text="Loading invoice..." />}

      {invoice && (
        <Invoice invoice={invoice}>
          {canPay && (
            <form onSubmit={handlePayment} noValidate>
              <h2 className="sa-pay-title">Record a payment</h2>
              <div className="sa-row">
                <div className="field">
                  <label htmlFor="pay-amount">Amount (LKR)</label>
                  <input id="pay-amount" type="number" min="0" step="0.01" value={amount}
                    onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="pay-method">How the customer paid</label>
                  <select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                    {Object.entries(METHOD_LABEL).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pay-date">Date paid</label>
                  <input id="pay-date" type="date" max={colomboToday()} value={paidOn}
                    onChange={(e) => setPaidOn(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="pay-reference">Reference (optional)</label>
                  <input id="pay-reference" maxLength={100} placeholder="Receipt or transfer number"
                    value={reference} onChange={(e) => setReference(e.target.value)} />
                </div>
              </div>
              <ErrorMessage message={formError} />
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Record payment"}
              </Button>
            </form>
          )}
        </Invoice>
      )}
    </div>
  );
}

export default InvoicePage;
