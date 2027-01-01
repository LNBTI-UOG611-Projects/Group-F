// Owner: Sunera (Sub Admin). Treatment plan for a request whose inspection is completed.
// Supervisor request: choose chemicals assigned to this service, see warnings for the people
// at the premises, and send the plan with precautions to the customer for permission.
// Calls:
//   GET  /api/categories/chemicals                       approved chemicals + safety details (Yasasmi)
//   GET  /api/sub-admin/inspections/:id/treatment-plan   the saved plan, or null
//   POST /api/sub-admin/inspections/:id/treatment-plan   { itemIds, precautionSummary }
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import { formatDateTime } from "./format";

// The customer's household answers (saved on the request) -> words
const HOUSEHOLD = [
  ["childrenPresent", "Children"],
  ["olderAdultsPresent", "Older adults"],
  ["pregnantPresent", "Someone pregnant"],
  ["petsPresent", "Pets"],
  ["foodAreasPresent", "Food areas"],
  ["breathingProblemsPresent", "Breathing problems or allergies"],
];

// A chemical's "extra care" code -> the household answer it is checked against
const EXTRA_CARE = {
  children: ["childrenPresent", "Children"],
  older_adults: ["olderAdultsPresent", "Older adults"],
  pregnant: ["pregnantPresent", "Someone pregnant"],
  pets: ["petsPresent", "Pets"],
  food_areas: ["foodAreasPresent", "Food areas"],
  breathing_problems: ["breathingProblemsPresent", "Breathing problems or allergies"],
};

// Plan status -> badge colour and words
const PLAN_STATUS = {
  awaiting_consent: ["pending", "Waiting for customer"],
  accepted: ["approved", "Customer agreed"],
  declined: ["rejected", "Customer declined"],
};

const HAZARD_TONE = { low: "approved", medium: "pending", high: "rejected" };

// Warnings for one chemical: which of its "extra care" groups are at the premises
function warningsFor(chemical, household) {
  return (chemical.safety?.extraCareFor || [])
    .filter((code) => EXTRA_CARE[code] && household[EXTRA_CARE[code][0]] === true)
    .map((code) => EXTRA_CARE[code][1]);
}

function TreatmentPlanCard({ request }) {
  const confirm = useConfirm();
  const toast = useToast();
  const inspectionId = request.inspectionId;
  const household = request.householdSafety || {};

  const [plan, setPlan] = useState(null);
  const [chemicals, setChemicals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState([]); // chemical ids
  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Load the plan and the approved chemicals together
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [planData, chemicalData] = await Promise.all([
          api.get(`/api/sub-admin/inspections/${inspectionId}/treatment-plan`),
          api.get("/api/categories/chemicals"),
        ]);
        if (!ignore) {
          setPlan(planData);
          setChemicals(chemicalData);
          setEditing(!planData); // no plan yet: open the form straight away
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

  // Only chemicals with safety details that are assigned to this service ("Other" = any)
  const usable = chemicals.filter(
    (c) => c.safety && (request.serviceCategoryId === "other" || c.serviceCategoryIds.includes(request.serviceCategoryId))
  );
  const chosenChemicals = usable.filter((c) => chosen.includes(c.id));
  const toggle = (id) => setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  function startEditing() {
    setChosen(plan ? plan.items.map((item) => item.itemId) : []);
    setSummary(plan ? plan.precautionSummary : "");
    setFormError("");
    setEditing(true);
  }

  // Fills the precautions box from the chosen chemicals' own precautions (the Sub Admin can edit it)
  function fillPrecautions() {
    const hours = Math.max(0, ...chosenChemicals.map((c) => c.safety.reEntryHours));
    setSummary(
      chosenChemicals.map((c) => `${c.name}: ${c.safety.precautions}`).join("\n") +
        `\nPlease keep everyone out of the treated area for ${hours} hour${hours === 1 ? "" : "s"} after treatment.`
    );
  }

  async function handleSend(event) {
    event.preventDefault();
    if (chosen.length === 0) return setFormError("Choose at least one chemical.");
    if (summary.trim().length < 10) return setFormError("Write the precautions for the customer (at least 10 characters).");

    const ok = await confirm({
      title: plan ? "Send the changed plan?" : "Send this plan to the customer?",
      message: plan
        ? "The customer will have to read it and agree again before the treatment can start."
        : "The customer will read the chemicals, side effects and precautions, and must agree before the treatment can start.",
      confirmLabel: "Send to customer",
    });
    if (!ok) return;

    setSaving(true);
    setFormError("");
    try {
      const saved = await api.post(`/api/sub-admin/inspections/${inspectionId}/treatment-plan`, {
        itemIds: chosen,
        precautionSummary: summary,
      });
      setPlan(saved);
      setEditing(false);
      toast.success(saved.version === 1 ? "Treatment plan sent to the customer" : `Plan version ${saved.version} sent to the customer`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const answered = HOUSEHOLD.filter(([key]) => household[key] === true).map(([, label]) => label);
  const [tone, statusLabel] = plan ? PLAN_STATUS[plan.status] || ["pending", plan.status] : [];

  return (
    <Card
      title="Treatment plan"
      actions={plan && <StatusBadge status={plan.treatmentStatus === "completed" ? "completed" : tone}
        label={plan.treatmentStatus === "completed" ? "Treatment done" : statusLabel} />}
    >
      <dl className="sa-details">
        <dt>At the premises</dt>
        <dd>
          {request.householdSafety ? (answered.length ? answered.join(", ") : "None of the listed groups") : "Not given (older request)"}
          {household.otherConcerns && <span className="text-muted"> · {household.otherConcerns}</span>}
        </dd>
      </dl>

      <ErrorMessage message={error} />
      {loading && <LoadingSpinner text="Loading treatment plan..." />}

      {/* The saved plan */}
      {!loading && plan && !editing && (
        <>
          <dl className="sa-details">
            <dt>Version</dt>
            <dd>{plan.version} · sent {formatDateTime(plan.updatedAt)}</dd>
            {plan.decidedAt && (
              <>
                <dt>Customer answered</dt>
                <dd>{formatDateTime(plan.decidedAt)}</dd>
              </>
            )}
            <dt>Chemicals</dt>
            <dd>{plan.items.map((item) => item.name).join(", ")}</dd>
            <dt>Stay out</dt>
            <dd>{plan.reEntryHours} hours after treatment</dd>
            <dt>Precautions</dt>
            <dd className="sa-pre">{plan.precautionSummary}</dd>
          </dl>
          {plan.warnings.length > 0 && (
            <ul className="sa-warnings">{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          )}
          {plan.treatmentStatus !== "completed" && (
            <Button variant="secondary" onClick={startEditing}>Change plan</Button>
          )}
          {/* The report exists only after the customer agreed and the treatment is finished */}
          {plan.status === "accepted" && plan.treatmentStatus === "completed" && (
            <Link className="sa-link" to={`/sub-admin/service-reports/${inspectionId}`}>
              View service report →
            </Link>
          )}
        </>
      )}

      {/* Create / change the plan */}
      {!loading && !error && editing && (
        <form onSubmit={handleSend} noValidate>
          <p className="sa-label">Approved chemicals for this service</p>
          {usable.length === 0 ? (
            <p className="text-muted">
              No approved chemicals with safety details are assigned to this service yet. Ask the Main Admin.
            </p>
          ) : (
            <ul className="sa-chem-list">
              {usable.map((c) => {
                const warnings = warningsFor(c, household);
                const pestMatch = c.pestCategoryIds.some((p) => (request.pestCategoryIds || []).includes(p));
                return (
                  <li key={c.id} className={chosen.includes(c.id) ? "is-chosen" : ""}>
                    <label className="sa-chem">
                      <input type="checkbox" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} />
                      <span>
                        <strong>{c.name}</strong>{" "}
                        <StatusBadge status={HAZARD_TONE[c.safety.hazardLevel]} label={`${c.safety.hazardLevel} hazard`} />
                        <span className="text-muted sa-chem-meta">
                          {c.pests.join(", ") || "No pests listed"}{pestMatch ? " · matches this request" : ""}
                          {" · "}stay out {c.safety.reEntryHours} h
                        </span>
                        {warnings.length > 0 && (
                          <span className="sa-chem-warning">Extra care needed: {warnings.join(", ")} at the premises</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="field">
            <label htmlFor="plan-precautions">Precautions for the customer</label>
            <textarea id="plan-precautions" rows={5} maxLength={2000} value={summary}
              onChange={(e) => setSummary(e.target.value)} />
          </div>
          <div className="sa-plan-actions">
            <Button variant="secondary" small onClick={fillPrecautions} disabled={chosen.length === 0}>
              Fill from chosen chemicals
            </Button>
          </div>

          <ErrorMessage message={formError} />
          <div className="sa-plan-actions">
            <Button type="submit" disabled={saving || usable.length === 0}>{saving ? "Sending..." : "Send to customer"}</Button>
            {plan && <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>}
          </div>
        </form>
      )}
    </Card>
  );
}

export default TreatmentPlanCard;
