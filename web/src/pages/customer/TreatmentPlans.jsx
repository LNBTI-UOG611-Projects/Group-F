// Owner: Dulni (Customer). Treatment plans: read the chemicals and precautions, then agree or decline.
// Supervisor request: the customer's permission is needed before any chemical is used.
// Calls my backend:
//   GET   /api/customers/treatment-plans
//   PATCH /api/customers/treatment-plans/:id/decision   { decision, version, acknowledged }
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import { getServiceLabel } from "./requestOptions";
import "./TreatmentPlans.css";

// Plan status -> badge colour and words
const STATUS = {
  awaiting_consent: ["pending", "Waiting for your answer"],
  accepted: ["approved", "You agreed"],
  declined: ["rejected", "You declined"],
};
const HAZARD_TONE = { low: "approved", medium: "pending", high: "rejected" };

// "2026-12-12T05:00:00.000Z" -> "12 Dec 2026, 10:30"
const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-";

// One plan: chemicals, warnings, precautions and the answer buttons
function PlanCard({ plan, onAnswered }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [readIt, setReadIt] = useState(false); // "I have read..." tick box
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [tone, label] = STATUS[plan.status] || ["pending", plan.status];
  const waiting = plan.status === "awaiting_consent";

  async function answer(decision) {
    const agreeing = decision === "accepted";
    if (agreeing && !readIt) return setError("Please tick the box to confirm you have read everything.");

    const ok = await confirm({
      title: agreeing ? "Agree to this treatment?" : "Decline this treatment?",
      message: agreeing
        ? `You agree that PCI Colombo may use ${plan.items.map((i) => i.name).join(", ")} at ${plan.locationName}, and you will follow the precautions.`
        : "No chemicals will be used. PCI Colombo may contact you to discuss other options.",
      confirmLabel: agreeing ? "I agree" : "Decline",
      tone: agreeing ? "primary" : "danger",
    });
    if (!ok) return;

    setSaving(true);
    setError("");
    try {
      const saved = await api.patch(`/api/customers/treatment-plans/${plan.id}/decision`, {
        decision,
        version: plan.version, // the version I actually read
        acknowledged: agreeing && readIt,
      });
      onAnswered(saved);
      toast.success(agreeing ? "Thank you, you agreed to the treatment" : "You declined the treatment");
    } catch (err) {
      setError(err.message); // e.g. "This plan has been changed. Please read the new version..."
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="tp-plan">
      <div className="tp-head">
        <div>
          <h3 className="tp-title">{plan.locationName} · {getServiceLabel({ serviceCategoryId: plan.serviceCategoryId })}</h3>
          <p className="text-muted tp-meta">
            Version {plan.version} · sent {formatDateTime(plan.updatedAt)}
            {plan.decidedAt && ` · answered ${formatDateTime(plan.decidedAt)}`}
          </p>
        </div>
        <StatusBadge status={plan.treatmentStatus === "completed" ? "completed" : tone}
          label={plan.treatmentStatus === "completed" ? "Treatment done" : label} />
      </div>

      {plan.warnings?.length > 0 && (
        <div className="tp-warnings" role="note">
          <strong>Please take extra care:</strong>
          <ul>{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      <p className="tp-stayout">
        Keep everyone out of the treated area for <strong>{plan.reEntryHours} hours</strong> after treatment.
      </p>

      <h4 className="tp-subtitle">Chemicals we plan to use</h4>
      <ul className="tp-chemicals">
        {plan.items.map((item) => (
          <li key={item.itemId}>
            <div className="tp-chem-head">
              <strong>{item.name}</strong>
              <StatusBadge status={HAZARD_TONE[item.hazardLevel]} label={`${item.hazardLevel} hazard`} />
            </div>
            {item.activeIngredient && <p className="text-muted tp-small">Active ingredient: {item.activeIngredient}</p>}
            <dl className="tp-details">
              <dt>Possible side effects</dt><dd>{item.sideEffects}</dd>
              <dt>Precautions</dt><dd>{item.precautions}</dd>
              <dt>First aid</dt><dd>{item.firstAid}</dd>
            </dl>
          </li>
        ))}
      </ul>

      <h4 className="tp-subtitle">What you need to do</h4>
      <p className="tp-summary">{plan.precautionSummary}</p>

      {waiting && (
        <div className="tp-answer">
          <label className="tp-check">
            <input type="checkbox" checked={readIt} onChange={(e) => setReadIt(e.target.checked)} />
            I have read the side effects and precautions above and will follow them.
          </label>
          <ErrorMessage message={error} />
          <div className="tp-buttons">
            <Button onClick={() => answer("accepted")} disabled={saving}>I agree</Button>
            <Button variant="secondary" onClick={() => answer("declined")} disabled={saving}>Decline</Button>
          </div>
        </div>
      )}
    </li>
  );
}

function TreatmentPlans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/customers/treatment-plans")
      .then(setPlans)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const replace = (saved) => setPlans((list) => list.map((p) => (p.id === saved.id ? { ...p, ...saved } : p)));
  const waitingCount = plans.filter((p) => p.status === "awaiting_consent").length;

  return (
    <Card title="Treatment Plans">
      <p className="text-muted tp-intro">
        After the inspection, we send you the chemicals we plan to use with their side effects and
        precautions. No chemicals are used until you agree.
      </p>
      {waitingCount > 0 && (
        <p className="tp-alert" role="status">
          {waitingCount} plan{waitingCount > 1 ? "s are" : " is"} waiting for your answer.
        </p>
      )}
      <ErrorMessage message={error} />
      {loading ? (
        <LoadingSpinner />
      ) : plans.length === 0 ? (
        !error && <EmptyState message="No treatment plans yet. You'll see one here after your inspection." />
      ) : (
        <ul className="tp-list">
          {plans.map((plan) => <PlanCard key={`${plan.id}-${plan.version}`} plan={plan} onAnswered={replace} />)}
        </ul>
      )}
    </Card>
  );
}

export default TreatmentPlans;
