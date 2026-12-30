// Owner: Yasasmi (Main Admin). Stock panel for one inventory item (opened from the Inventory page).
// Calls:
//   GET  /api/admin/inventory/:id/movements   history, newest first
//   POST /api/admin/inventory/:id/movements   { movementType: "receipt" | "consumption", quantity, notes }
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useToast } from "../../components/common/feedback";

const MOVEMENT_LABELS = {
  receipt: "Received",
  consumption: "Issued",
  opening_balance: "Opening balance",
};

// Firestore timestamps arrive as { _seconds } in JSON; new ones we add ourselves are Dates
function formatDate(value) {
  const date = value?._seconds ? new Date(value._seconds * 1000) : value instanceof Date ? value : null;
  return date
    ? date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "-";
}

function StockPanel({ item, onClose, onStockChange }) {
  const toast = useToast();     // success messages in the corner
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [movementType, setMovementType] = useState("receipt");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // READ: load the history when the panel opens.
  // (Inventory.jsx gives the panel key={item.id}, so opening another item starts a fresh panel.)
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await api.get(`/api/admin/inventory/${item.id}/movements`);
        if (!cancelled) setMovements(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  // CREATE: receive or issue stock
  async function handleSave(event) {
    event.preventDefault();
    const amount = Number(quantity);
    if (!Number.isInteger(amount) || amount <= 0) {
      setFormError("Enter a whole number greater than 0.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const movement = await api.post(`/api/admin/inventory/${item.id}/movements`, {
        movementType,
        quantity: amount,
        notes,
      });
      setMovements((list) => [{ ...movement, createdAt: new Date() }, ...list]);
      onStockChange(item.id, movement.quantityAfter); // update the table
      toast.success(
        `${movement.movementType === "receipt" ? "Received" : "Issued"} ${movement.quantity} ${item.unit} of ${item.name}`
      );
      setQuantity("");
      setNotes("");
    } catch (err) {
      setFormError(err.message); // e.g. "Not enough stock: 7 units available"
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="stock-panel" aria-label={`Stock for ${item.name}`}>
      <div className="stock-header">
        <div>
          <h3>Stock – {item.name}</h3>
          <p className="text-muted">
            On hand: <strong>{item.quantityOnHand} {item.unit}</strong>
            {item.quantityReserved > 0 && ` (${item.quantityReserved} reserved)`} · Reorder at {item.reorderLevel} {item.unit}
          </p>
        </div>
        <Button variant="ghost" small onClick={onClose}>Close</Button>
      </div>

      {item.status === "active" ? (
        <form className="stock-form" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="stock-type">Movement</label>
            <select id="stock-type" value={movementType} onChange={(e) => setMovementType(e.target.value)}>
              <option value="receipt">Receive stock (+)</option>
              <option value="consumption">Issue stock (−)</option>
            </select>
          </div>
          <Input id="stock-quantity" label={`Quantity (${item.unit})`} type="number" min="1" step="1"
            value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <Input id="stock-notes" label="Notes (optional)" value={notes} maxLength={200}
            onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Supplier delivery, Job at Example Office" />
          <div className="stock-form-save">
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </form>
      ) : (
        <p className="text-muted">Archived items can't receive or issue stock.</p>
      )}
      <ErrorMessage message={formError} />

      <h4 className="stock-history-title">History</h4>
      <ErrorMessage message={error} />
      {loading ? (
        <LoadingSpinner text="Loading history..." />
      ) : movements.length === 0 ? (
        !error && <p className="text-muted">No stock movements yet. Stock added or used for this item will be listed here.</p>
      ) : (
        <ul className="stock-history">
          {movements.map((m) => (
            <li key={m.id}>
              <span className={`stock-amount ${m.movementType === "consumption" ? "out" : "in"}`}>
                {m.movementType === "consumption" ? "−" : "+"}{m.quantity}
              </span>
              <span>
                <strong>{MOVEMENT_LABELS[m.movementType] || m.movementType}</strong>
                {m.notes && <span className="text-muted"> · {m.notes}</span>}
              </span>
              <span className="text-muted stock-meta">
                {m.quantityAfter !== undefined && `→ ${m.quantityAfter} ${item.unit} · `}{formatDate(m.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default StockPanel;
