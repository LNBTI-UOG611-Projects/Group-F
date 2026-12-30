// Owner: Sunera (Sub Admin). The price for the work, sent to the customer after
// the inspection (claude/quotations.md). It doesn't depend on the treatment plan.
// Calls:
//   GET  /api/sub-admin/inspections/:id/quotation   the saved quotation, or null
//   POST /api/sub-admin/inspections/:id/quotation   { lines, discount, taxRate, validUntil, notes }
//   GET  /api/sub-admin/inspections/:id/treatment-plan   only to fill lines from the chosen chemicals
// The totals shown while typing are only a preview: the server works out the real ones.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import { QUOTATION_STATUS, colomboToday, formatDateTime, formatDay, formatMoney, roundMoney } from "./format";

const MAX_LINES = 20;
const emptyLine = () => ({ description: "", quantity: "1", unit: "", unitPrice: "" });

// The form keeps numbers as text (what the user typed); this turns them into numbers
const toNumber = (text) => (String(text).trim() === "" ? Number.NaN : Number(text));

function QuotationCard({ request }) {
  const confirm = useConfirm();
  const toast = useToast();
  const inspectionId = request.inspectionId;

  const [quotation, setQuotation] = useState(null);
  const [plan, setPlan] = useState(null); // the treatment plan, if one was sent
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Form
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState([emptyLine()]);
  const [discount, setDiscount] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [data, planData] = await Promise.all([
          api.get(`/api/sub-admin/inspections/${inspectionId}/quotation`),
          // The plan is only a helper here: if it fails, the quotation still works
          api.get(`/api/sub-admin/inspections/${inspectionId}/treatment-plan`).catch(() => null),
        ]);
        if (!ignore) {
          setQuotation(data);
          setPlan(planData);
          if (!data) startEditing(null); // no quotation yet: open the form straight away
        }
      } catch (err) {
        if (!ignore) setError(err.message);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [inspectionId]);

  // Fill the form: from the saved quotation, or empty with "valid for 30 days"
  function startEditing(from) {
    if (from) {
      setLines(from.lines.map((l) => ({ ...l, quantity: String(l.quantity), unitPrice: String(l.unitPrice) })));
      setDiscount(String(from.discount));
      setTaxRate(String(from.taxRate));
      setValidUntil(from.validUntil < colomboToday() ? "" : from.validUntil);
      setNotes(from.notes || "");
    } else {
      const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      setLines([emptyLine()]);
      setDiscount("0");
      setTaxRate("0");
      setValidUntil(in30Days.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" }));
      setNotes("");
    }
    setFormError("");
    setEditing(true);
  }

  function changeLine(index, field, value) {
    setLines((list) => list.map((l, i) => (i === index ? { ...l, [field]: value } : l)));
  }
  const addLine = () => setLines((list) => [...list, emptyLine()]);

  // One line per chemical in the treatment plan, with the price left empty to type in.
  // Chemicals already in the list are skipped, and an empty first line is replaced.
  const planLines = (plan?.items || []).map((item) => ({
    description: `${item.name} treatment`,
    quantity: "1",
    unit: "visit",
    unitPrice: "",
  }));
  function addFromPlan() {
    setLines((list) => {
      const used = new Set(list.map((l) => l.description.trim().toLowerCase()));
      const extra = planLines.filter((l) => !used.has(l.description.toLowerCase()));
      const isEmpty = (l) => !l.description.trim() && !String(l.unitPrice).trim();
      const kept = list.filter((l) => !isEmpty(l));
      const next = [...kept, ...extra].slice(0, MAX_LINES);
      return next.length > 0 ? next : list; // never leave the table with no lines
    });
    setFormError("");
  }
  const removeLine = (index) => setLines((list) => list.filter((_, i) => i !== index));

  // Preview of the totals (same formula as the server)
  const amounts = lines.map((l) => {
    const amount = toNumber(l.quantity) * toNumber(l.unitPrice);
    return Number.isFinite(amount) ? roundMoney(amount) : 0;
  });
  const subtotal = roundMoney(amounts.reduce((sum, a) => sum + a, 0));
  const discountValue = Number.isFinite(toNumber(discount)) ? toNumber(discount) : 0;
  const taxValue = Number.isFinite(toNumber(taxRate)) ? toNumber(taxRate) : 0;
  const taxAmount = roundMoney(((subtotal - discountValue) * taxValue) / 100);
  const total = roundMoney(subtotal - discountValue + taxAmount);

  async function handleSend(event) {
    event.preventDefault();
    setFormError("");

    // Quick checks here; the server checks everything again
    if (lines.some((l) => l.description.trim().length < 2)) {
      return setFormError("Every line needs a description (at least 2 characters).");
    }
    if (lines.some((l) => !(toNumber(l.quantity) > 0) || !(toNumber(l.unitPrice) >= 0))) {
      return setFormError("Every line needs a quantity above 0 and a unit price of 0 or more.");
    }
    if (!validUntil) return setFormError("Choose a 'valid until' date.");

    const ok = await confirm({
      title: quotation ? "Send the changed quotation?" : "Send this quotation to the customer?",
      message: `Total ${formatMoney(total)}. The customer will be able to accept or decline it.`,
      confirmLabel: "Send to customer",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const saved = await api.post(`/api/sub-admin/inspections/${inspectionId}/quotation`, {
        lines: lines.map((l) => ({
          description: l.description,
          quantity: toNumber(l.quantity),
          unit: l.unit,
          unitPrice: toNumber(l.unitPrice),
        })),
        discount: discountValue,
        taxRate: taxValue,
        validUntil,
        notes,
      });
      setQuotation(saved);
      setEditing(false);
      toast.success(saved.version === 1 ? "Quotation sent to the customer" : `Quotation version ${saved.version} sent`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const [tone, statusLabel] = quotation ? QUOTATION_STATUS[quotation.status] || ["pending", quotation.status] : [];
  const expired = quotation?.status === "sent" && quotation.validUntil < colomboToday();

  return (
    <Card
      title="Quotation"
      actions={quotation && <StatusBadge status={expired ? "archived" : tone} label={expired ? "Expired" : statusLabel} />}
    >
      <ErrorMessage message={error} />
      {loading && <LoadingSpinner text="Loading quotation..." />}

      {/* The saved quotation */}
      {!loading && quotation && !editing && (
        <>
          <div className="table-wrap">
            <table className="sa-table sa-quote-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="sa-num">Qty</th>
                  <th className="sa-num">Unit price</th>
                  <th className="sa-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {quotation.lines.map((l, i) => (
                  <tr key={i}>
                    <td>{l.description}</td>
                    <td className="sa-num">{l.quantity} {l.unit}</td>
                    <td className="sa-num">{formatMoney(l.unitPrice)}</td>
                    <td className="sa-num">{formatMoney(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="sa-totals">
            <dt>Subtotal</dt><dd>{formatMoney(quotation.subtotal)}</dd>
            <dt>Discount</dt><dd>− {formatMoney(quotation.discount)}</dd>
            <dt>Tax ({quotation.taxRate}%)</dt><dd>{formatMoney(quotation.taxAmount)}</dd>
            <dt className="sa-total">Total</dt><dd className="sa-total">{formatMoney(quotation.total)}</dd>
          </dl>

          <dl className="sa-details">
            <dt>Version</dt>
            <dd>{quotation.version} · sent {formatDateTime(quotation.updatedAt)}</dd>
            <dt>Valid until</dt>
            <dd className={expired ? "sa-high" : ""}>{formatDay(quotation.validUntil)}{expired ? " (expired)" : ""}</dd>
            {quotation.decidedAt && (
              <>
                <dt>Customer answered</dt>
                <dd>{formatDateTime(quotation.decidedAt)}</dd>
              </>
            )}
            <dt>Notes</dt>
            <dd className="sa-pre">{quotation.notes || "-"}</dd>
          </dl>

          {quotation.status !== "accepted" && (
            <div className="sa-plan-actions">
              <Button variant="secondary" onClick={() => startEditing(quotation)}>
                {quotation.status === "declined" || expired ? "Make a new version" : "Change quotation"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Create / change */}
      {!loading && !error && editing && (
        <form onSubmit={handleSend} noValidate>
          <div className="table-wrap">
            <table className="sa-table sa-quote-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit</th>
                  <th>Unit price (LKR)</th>
                  <th className="sa-num">Amount</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td>
                      <input className="sa-quote-input" aria-label={`Line ${i + 1} item`} maxLength={200}
                        placeholder="e.g. Gel bait treatment" value={l.description}
                        onChange={(e) => changeLine(i, "description", e.target.value)} />
                    </td>
                    <td>
                      <input className="sa-quote-input sa-quote-small" aria-label={`Line ${i + 1} quantity`}
                        type="number" min="0" step="any" value={l.quantity}
                        onChange={(e) => changeLine(i, "quantity", e.target.value)} />
                    </td>
                    <td>
                      <input className="sa-quote-input sa-quote-small" aria-label={`Line ${i + 1} unit`} maxLength={20}
                        placeholder="visit" value={l.unit}
                        onChange={(e) => changeLine(i, "unit", e.target.value)} />
                    </td>
                    <td>
                      <input className="sa-quote-input" aria-label={`Line ${i + 1} unit price`}
                        type="number" min="0" step="0.01" value={l.unitPrice}
                        onChange={(e) => changeLine(i, "unitPrice", e.target.value)} />
                    </td>
                    <td className="sa-num">{formatMoney(amounts[i])}</td>
                    <td>
                      {lines.length > 1 && (
                        <Button variant="ghost" small onClick={() => removeLine(i)} aria-label={`Remove line ${i + 1}`}>
                          Remove
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sa-plan-actions">
            <Button variant="secondary" small onClick={addLine} disabled={lines.length >= MAX_LINES}>
              + Add line
            </Button>
            {planLines.length > 0 && (
              <Button variant="secondary" small onClick={addFromPlan}>
                Add chemicals from the treatment plan
              </Button>
            )}
          </div>

          <div className="sa-row">
            <div className="field">
              <label htmlFor="quote-discount">Discount (LKR)</label>
              <input id="quote-discount" type="number" min="0" step="0.01" value={discount}
                onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="quote-tax">Tax (%)</label>
              <input id="quote-tax" type="number" min="0" max="30" step="0.01" value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="quote-valid">Valid until</label>
              <input id="quote-valid" type="date" min={colomboToday()} value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="quote-notes">Notes for the customer (optional)</label>
            <textarea id="quote-notes" rows={3} maxLength={1000} value={notes}
              placeholder="e.g. 2 visits, 2 weeks apart"
              onChange={(e) => setNotes(e.target.value)} />
          </div>

          <dl className="sa-totals">
            <dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd>
            <dt>Discount</dt><dd>− {formatMoney(discountValue)}</dd>
            <dt>Tax ({taxValue}%)</dt><dd>{formatMoney(taxAmount)}</dd>
            <dt className="sa-total">Total (preview)</dt><dd className="sa-total">{formatMoney(total)}</dd>
          </dl>

          <ErrorMessage message={formError} />
          <div className="sa-plan-actions">
            <Button type="submit" disabled={saving}>{saving ? "Sending..." : "Send to customer"}</Button>
            {quotation && (
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}

export default QuotationCard;
