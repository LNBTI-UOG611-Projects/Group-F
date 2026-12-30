// Owner: Yasasmi (Main Admin). Inventory page.
// Calls the admin API (INTERIM_PLAN §4):
//   GET   /api/admin/inventory              list
//   POST  /api/admin/inventory              create { name, itemType, sku, unit, reorderLevel, pestCategoryIds }
//   PATCH /api/admin/inventory/:id          edit { name, reorderLevel, pestCategoryIds }
//   PATCH /api/admin/inventory/:id/archive
//   PATCH /api/admin/inventory/:id/restore
//   PATCH /api/admin/inventory/:id/approve   (chemicals waiting for review)
// Receiving and issuing stock happens in StockPanel.jsx.
// and GET /api/categories/pests for the pest checkboxes.
// Stock quantities are not edited here: they change only through stock movements.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import StockPanel from "./StockPanel";
import ChemicalSafetyPanel from "./ChemicalSafetyPanel";
import "./Inventory.css";

const ITEM_TYPES = {
  chemical: "Chemical",
  equipment: "Equipment",
  other_consumable: "Other consumable",
};

const EMPTY_FORM = {
  name: "",
  itemType: "equipment",
  sku: "",
  unit: "",
  reorderLevel: "",
  pestCategoryIds: [],
};

// An item is low on stock when what's on hand is at or below the reorder level
const isLowStock = (item) => item.status === "active" && item.quantityOnHand <= item.reorderLevel;

// A chemical has safety details when the hazard level, side effects, precautions, first aid
// and at least one service are filled in (same rule as the server's hasSafetyDetails)
function hasSafety(item) {
  const s = item.safety;
  return Boolean(s && s.hazardLevel && s.sideEffects && s.precautions && s.firstAid && item.serviceCategoryIds?.length);
}

function Inventory() {
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner
  // The dashboard's "Low stock items" card opens this page as /main-admin/inventory?show=low
  const [searchParams] = useSearchParams();
  const [lowOnly, setLowOnly] = useState(searchParams.get("show") === "low");
  const [items, setItems] = useState([]);
  const [pests, setPests] = useState([]);        // active pest categories for the checkboxes
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The form is used for "add" (editingId = null) and "edit" (editingId = an id)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [stockItemId, setStockItemId] = useState(null); // item whose stock panel is open
  const [safetyItemId, setSafetyItemId] = useState(null); // chemical whose safety panel is open
  const [services, setServices] = useState([]);           // active services for the safety panel

  // READ: load the items and the pest categories together when the page opens
  useEffect(() => {
    async function load() {
      try {
        const [itemList, pestList, serviceList] = await Promise.all([
          api.get("/api/admin/inventory"),
          api.get("/api/categories/pests"),
          api.get("/api/categories/services"),
        ]);
        itemList.sort((a, b) => a.name.localeCompare(b.name));
        setItems(itemList);
        setPests(pestList);
        setServices(serviceList);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // "cockroaches" -> "Cockroaches" for the table
  const pestName = (id) => pests.find((p) => p.id === id)?.name || id;

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  function openEditForm(item) {
    setEditingId(item.id);
    setForm({
      ...EMPTY_FORM,
      name: item.name,
      reorderLevel: String(item.reorderLevel),
      pestCategoryIds: item.pestCategoryIds || [],
    });
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  }

  // Tick or untick one pest category
  function togglePest(id) {
    setForm((f) => ({
      ...f,
      pestCategoryIds: f.pestCategoryIds.includes(id)
        ? f.pestCategoryIds.filter((p) => p !== id)
        : [...f.pestCategoryIds, id],
    }));
  }

  // CREATE or UPDATE
  async function handleSave(event) {
    event.preventDefault();

    const reorderLevel = Number(form.reorderLevel);
    if (form.name.trim().length < 2) return setFormError("Name must be at least 2 characters.");
    if (form.reorderLevel === "" || !Number.isFinite(reorderLevel) || reorderLevel < 0) {
      return setFormError("Reorder level must be 0 or more.");
    }

    // Edit may only change these three fields (the server refuses others)
    const body = { name: form.name.trim(), reorderLevel, pestCategoryIds: form.pestCategoryIds };
    if (!editingId) {
      if (!form.sku.trim()) return setFormError("SKU is required (letters, numbers, - or _).");
      if (!form.unit.trim()) return setFormError("Unit is required, e.g. grams or units.");
      body.itemType = form.itemType;
      body.sku = form.sku.trim();
      body.unit = form.unit.trim();
    }

    setSaving(true);
    setFormError("");
    try {
      const saved = editingId
        ? await api.patch(`/api/admin/inventory/${editingId}`, body)
        : await api.post("/api/admin/inventory", body);

      setItems((list) =>
        (editingId ? list.map((i) => (i.id === editingId ? saved : i)) : [...list, saved])
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      toast.success(editingId ? `"${saved.name}" updated` : `"${saved.name}" added to inventory`);
      closeForm();
    } catch (err) {
      setFormError(err.message); // e.g. "Invalid SKU"
    } finally {
      setSaving(false);
    }
  }

  // ARCHIVE (we never delete)
  async function handleArchive(item) {
    const ok = await confirm({
      title: "Archive this item?",
      message: `"${item.name}" will no longer be used for new jobs. You can restore it later.`,
      confirmLabel: "Archive",
      tone: "danger",
    });
    if (!ok) return;

    setError("");
    try {
      await api.patch(`/api/admin/inventory/${item.id}/archive`);
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, status: "archived" } : i)));
      toast.success(`"${item.name}" archived`);
    } catch (err) {
      setError(err.message); // e.g. "Cannot archive item with reserved stock"
    }
  }

  // RESTORE: make an archived item active again
  async function handleRestore(item) {
    setError("");
    try {
      await api.patch(`/api/admin/inventory/${item.id}/restore`);
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, status: "active" } : i)));
      toast.success(`"${item.name}" restored`);
    } catch (err) {
      setError(err.message);
    }
  }

  // APPROVE: a chemical waiting for review
  async function handleApprove(item) {
    // The server refuses too; this just explains it straight away
    if (!hasSafety(item)) {
      setError(`Add the safety details of "${item.name}" first (Safety button), then approve it.`);
      setSafetyItemId(item.id);
      setStockItemId(null);
      return;
    }
    const ok = await confirm({
      title: "Approve this chemical?",
      message: `"${item.name}" will be marked as approved for use on jobs.`,
      confirmLabel: "Approve",
    });
    if (!ok) return;
    setError("");
    try {
      await api.patch(`/api/admin/inventory/${item.id}/approve`);
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, approvalStatus: "approved" } : i)));
      toast.success(`"${item.name}" approved`);
    } catch (err) {
      setError(err.message);
    }
  }

  // Called by StockPanel after stock is received or issued
  function handleStockChange(itemId, quantityAfter) {
    setItems((list) => list.map((i) => (i.id === itemId ? { ...i, quantityOnHand: quantityAfter } : i)));
  }

  // Called by ChemicalSafetyPanel after saving
  function handleSafetySaved(saved) {
    setItems((list) => list.map((i) => (i.id === saved.id ? { ...i, ...saved } : i)));
    setSafetyItemId(null);
    setError("");
  }

  const stockItem = items.find((i) => i.id === stockItemId);
  const safetyItem = items.find((i) => i.id === safetyItemId);
  const lowStockCount = items.filter(isLowStock).length;
  const visibleItems = lowOnly && lowStockCount > 0 ? items.filter(isLowStock) : items; // never an empty list with no way back

  return (
    <Card
      title="Inventory"
      actions={!formOpen && <Button onClick={openAddForm}>Add item</Button>}
    >
      {lowStockCount > 0 && (
        <p className="inventory-alert">
          {lowStockCount} item{lowStockCount > 1 ? "s are" : " is"} at or below the reorder level.{" "}
          <button type="button" className="inventory-alert-toggle" onClick={() => setLowOnly(!lowOnly)}>
            {lowOnly ? "Show all items" : "Show only these"}
          </button>
        </p>
      )}

      {formOpen && (
        <form className="inventory-form" onSubmit={handleSave}>
          <h3>{editingId ? "Edit item" : "New item"}</h3>

          <div className="inventory-form-grid">
            <Input
              id="item-name"
              label="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Spray Pump"
              maxLength={150}
              autoFocus
            />

            {/* Type, SKU and unit are fixed after creation */}
            {!editingId && (
              <>
                <div className="field">
                  <label htmlFor="item-type">Type</label>
                  <select
                    id="item-type"
                    value={form.itemType}
                    onChange={(e) => setForm({ ...form, itemType: e.target.value })}
                  >
                    {Object.entries(ITEM_TYPES).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
                <Input
                  id="item-sku"
                  label="SKU (code)"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="e.g. EQ-PUMP-001"
                  maxLength={40}
                />
                <Input
                  id="item-unit"
                  label="Unit"
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="e.g. units, grams, litres"
                  maxLength={30}
                />
              </>
            )}

            <Input
              id="item-reorder"
              label="Reorder level"
              type="number"
              min="0"
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
            />
          </div>

          <fieldset className="inventory-pests">
            <legend>Used for these pests (optional)</legend>
            {pests.map((pest) => (
              <label key={pest.id} className="inventory-pest">
                <input
                  type="checkbox"
                  checked={form.pestCategoryIds.includes(pest.id)}
                  onChange={() => togglePest(pest.id)}
                />
                {pest.name}
              </label>
            ))}
          </fieldset>

          {!editingId && form.itemType === "chemical" && (
            <p className="text-muted">New chemicals start as "Pending review" until they are approved.</p>
          )}

          <ErrorMessage message={formError} />
          <div className="inventory-form-actions">
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
            <Button variant="ghost" onClick={closeForm} disabled={saving}>Cancel</Button>
          </div>
        </form>
      )}

      {safetyItem && (
        <ChemicalSafetyPanel
          key={safetyItem.id}
          item={safetyItem}
          services={services}
          onClose={() => setSafetyItemId(null)}
          onSaved={handleSafetySaved}
        />
      )}

      {stockItem && (
        <StockPanel
          key={stockItem.id}
          item={stockItem}
          onClose={() => setStockItemId(null)}
          onStockChange={handleStockChange}
        />
      )}

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        !error && <EmptyState
          message="No inventory items yet - add your first item."
          action={!formOpen && <Button variant="secondary" onClick={openAddForm}>Add item</Button>}
        />
      ) : (
        <div className="table-wrap">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Type</th>
                <th>On hand</th>
                <th>Reorder at</th>
                <th>Pests</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="inventory-name">{item.name}</span>
                    <span className="text-muted inventory-sku">{item.sku}</span>
                  </td>
                  <td>
                    {ITEM_TYPES[item.itemType] || item.itemType}
                    {item.approvalStatus && (
                      <div><StatusBadge status={item.approvalStatus} /></div>
                    )}
                    {item.itemType === "chemical" && !hasSafety(item) && (
                      <div><StatusBadge status="rejected" label="Safety details missing" /></div>
                    )}
                  </td>
                  <td>
                    {item.quantityOnHand} {item.unit}
                    {isLowStock(item) && <div><StatusBadge status="low_stock" label="Low stock" /></div>}
                  </td>
                  <td>{item.reorderLevel} {item.unit}</td>
                  <td>{(item.pestCategoryIds || []).map(pestName).join(", ") || "-"}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>
                    {item.status === "active" ? (
                      <div className="inventory-actions">
                        <Button variant="secondary" small onClick={() => openEditForm(item)}>Edit</Button>
                        <Button variant="secondary" small onClick={() => { setStockItemId(item.id); setSafetyItemId(null); }}>Stock</Button>
                        {item.itemType === "chemical" && (
                          <Button variant="secondary" small onClick={() => { setSafetyItemId(item.id); setStockItemId(null); }}>Safety</Button>
                        )}
                        {item.approvalStatus === "pending_review" && (
                          <Button small onClick={() => handleApprove(item)}>Approve</Button>
                        )}
                        <Button variant="ghost" small onClick={() => handleArchive(item)}>Archive</Button>
                      </div>
                    ) : (
                      <Button variant="ghost" small onClick={() => handleRestore(item)}>Restore</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default Inventory;
