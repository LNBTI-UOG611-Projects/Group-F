// Owner: Yasasmi (Main Admin). Safety details panel for one chemical (opened from the Inventory page).
// Saves with PATCH /api/admin/inventory/:id/safety (chemicalSafety.service.js):
//   { serviceCategoryIds, hazardLevel, activeIngredient, sideEffects, precautions, firstAid,
//     reEntryHours, extraCareFor, source }
// The text must be copied from the product label or safety data sheet: the system never
// makes up safety advice. A chemical can only be approved after this is filled in.
import { useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useToast } from "../../components/common/feedback";

const HAZARD_LABELS = { low: "Low", medium: "Medium", high: "High" };

// Same codes as the customer's household answers (the Sub Admin sees warnings when they match)
const EXTRA_CARE_LABELS = {
  children: "Children",
  older_adults: "Older adults",
  pregnant: "Pregnant women",
  pets: "Pets",
  food_areas: "Food areas",
  breathing_problems: "People with breathing problems or allergies",
};

// Start the form from what is saved (or empty)
function formFrom(item) {
  const s = item.safety || {};
  return {
    serviceCategoryIds: item.serviceCategoryIds || [],
    hazardLevel: s.hazardLevel || "",
    activeIngredient: s.activeIngredient || "",
    sideEffects: s.sideEffects || "",
    precautions: s.precautions || "",
    firstAid: s.firstAid || "",
    reEntryHours: s.reEntryHours !== undefined ? String(s.reEntryHours) : "",
    extraCareFor: s.extraCareFor || [],
    source: s.source || "",
  };
}

function ChemicalSafetyPanel({ item, services, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => formFrom(item));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  // Tick / untick a value in one of the checkbox lists
  const toggle = (field, value) =>
    setForm({
      ...form,
      [field]: form[field].includes(value) ? form[field].filter((v) => v !== value) : [...form[field], value],
    });

  async function handleSave(event) {
    event.preventDefault();
    // Quick checks in the browser (the server checks everything again)
    if (form.serviceCategoryIds.length === 0) return setError("Choose at least one service.");
    if (!form.hazardLevel) return setError("Choose the hazard level.");
    const hours = Number(form.reEntryHours);
    if (form.reEntryHours === "" || !Number.isInteger(hours) || hours < 0 || hours > 168) {
      return setError("Stay-out time must be a whole number of hours from 0 to 168.");
    }

    setSaving(true);
    setError("");
    try {
      const saved = await api.patch(`/api/admin/inventory/${item.id}/safety`, { ...form, reEntryHours: hours });
      onSaved(saved);
      toast.success(`Safety details saved for "${item.name}"`);
    } catch (err) {
      setError(err.message); // e.g. "Side effects must be 5 to 1000 characters"
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="stock-panel safety-panel" aria-label={`Safety details of ${item.name}`}>
      <div className="stock-header">
        <div>
          <h3>Safety details · {item.name}</h3>
          <p className="text-muted">
            Copy these from the product label or safety data sheet. Customers see them before they
            agree to a treatment, and employees see them before they start.
          </p>
        </div>
        <Button variant="ghost" small onClick={onClose}>Close</Button>
      </div>

      <form onSubmit={handleSave}>
        <fieldset className="safety-group">
          <legend>May be used for these services</legend>
          <div className="safety-checks">
            {services.map((service) => (
              <label key={service.id} className="safety-check">
                <input type="checkbox" checked={form.serviceCategoryIds.includes(service.id)}
                  onChange={() => toggle("serviceCategoryIds", service.id)} />
                {service.name}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="safety-grid">
          <div className="field">
            <label htmlFor="safety-hazard">Hazard level</label>
            <select id="safety-hazard" value={form.hazardLevel} onChange={set("hazardLevel")}>
              <option value="">Choose...</option>
              {Object.entries(HAZARD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <Input id="safety-hours" label="Stay-out time after treatment (hours)" type="number" min="0" max="168" step="1"
            value={form.reEntryHours} onChange={set("reEntryHours")} />
          <Input id="safety-ingredient" label="Active ingredient (optional)" maxLength={120}
            value={form.activeIngredient} onChange={set("activeIngredient")} />
          <Input id="safety-source" label="Source of these details" maxLength={150}
            placeholder="e.g. Product label / safety data sheet" value={form.source} onChange={set("source")} />
        </div>

        <div className="field">
          <label htmlFor="safety-side">Possible side effects</label>
          <textarea id="safety-side" rows={3} maxLength={1000} value={form.sideEffects} onChange={set("sideEffects")} />
        </div>
        <div className="field">
          <label htmlFor="safety-precautions">Precautions (before, during and after treatment)</label>
          <textarea id="safety-precautions" rows={4} maxLength={1500} value={form.precautions} onChange={set("precautions")} />
        </div>
        <div className="field">
          <label htmlFor="safety-firstaid">First aid</label>
          <textarea id="safety-firstaid" rows={3} maxLength={1000} value={form.firstAid} onChange={set("firstAid")} />
        </div>

        <fieldset className="safety-group">
          <legend>Needs extra care when these are at the premises</legend>
          <div className="safety-checks">
            {Object.entries(EXTRA_CARE_LABELS).map(([code, label]) => (
              <label key={code} className="safety-check">
                <input type="checkbox" checked={form.extraCareFor.includes(code)} onChange={() => toggle("extraCareFor", code)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <ErrorMessage message={error} />
        <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save safety details"}</Button>
      </form>
    </section>
  );
}

export default ChemicalSafetyPanel;
