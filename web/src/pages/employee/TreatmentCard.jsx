// Owner: Sasindi (Employee). The treatment part of a completed inspection.
// Supervisor request: before using chemicals, check that the customer agreed, read the
// precautions, and confirm the safety checklist. Only then can the treatment be marked done.
// Uses inspection.treatmentPlan (from GET /api/employee/inspections/:id) and calls
//   PATCH /api/employee/inspections/:id/treatment/complete   { checks: { ... } }
import { useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import { formatDateTime } from "./format";

// The safety checklist (same keys as TREATMENT_CHECKS on the server)
const CHECKS = [
  ["explainedToCustomer", "I explained the precautions and the stay-out time to the customer"],
  ["peoplePetsAway", "Children, other people and pets are away from the area"],
  ["foodCovered", "Food, dishes and drinking water are covered or removed"],
  ["protectiveEquipment", "I am wearing the protective equipment"],
  ["areaLeftSafe", "I cleaned up and left the area safe"],
];

const HAZARD_TONE = { low: "approved", medium: "pending", high: "rejected" };

function TreatmentCard({ inspectionId, plan, onUpdated }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [checks, setChecks] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!plan) {
    return (
      <Card title="Treatment">
        <p className="text-muted">The Sub Admin has not made a treatment plan yet.</p>
      </Card>
    );
  }

  const allChecked = CHECKS.every(([key]) => checks[key]);

  async function handleDone() {
    if (!allChecked) return setError("Please tick every safety check first.");
    const ok = await confirm({
      title: "Mark the treatment as done?",
      message: `Only do this after applying ${plan.items.map((i) => i.name).join(", ")} as planned.`,
      confirmLabel: "Treatment done",
    });
    if (!ok) return;

    setSaving(true);
    setError("");
    try {
      const updated = await api.patch(`/api/employee/inspections/${inspectionId}/treatment/complete`, { checks });
      onUpdated(updated);
      toast.success("Treatment marked as done");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Waiting / declined: show a clear stop message
  if (plan.status !== "accepted") {
    const declined = plan.status === "declined";
    return (
      <Card title="Treatment" actions={<StatusBadge status={declined ? "rejected" : "pending"}
        label={declined ? "Customer declined" : "Waiting for customer"} />}>
        <p className="emp-stop" role="alert">
          {declined
            ? "The customer declined this treatment. Do not use any chemicals."
            : "The customer has not agreed yet. Do not use any chemicals until they agree."}
        </p>
      </Card>
    );
  }

  const done = plan.treatmentStatus === "completed";

  return (
    <Card title="Treatment" actions={<StatusBadge status={done ? "completed" : "approved"}
      label={done ? "Treatment done" : "Customer agreed"} />}>
      <dl className="emp-details">
        <dt>Customer agreed</dt>
        <dd>{formatDateTime(plan.decidedAt)} (plan version {plan.version})</dd>
        <dt>Stay out</dt>
        <dd>{plan.reEntryHours} hours after treatment</dd>
      </dl>

      {plan.warnings?.length > 0 && (
        <ul className="emp-warnings">{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}

      <ul className="emp-chemicals">
        {plan.items.map((item) => (
          <li key={item.itemId}>
            <strong>{item.name}</strong>{" "}
            <StatusBadge status={HAZARD_TONE[item.hazardLevel]} label={`${item.hazardLevel} hazard`} />
            <p className="emp-small"><b>Precautions:</b> {item.precautions}</p>
            <p className="emp-small"><b>First aid:</b> {item.firstAid}</p>
          </li>
        ))}
      </ul>
      <p className="emp-small emp-pre"><b>Told to the customer:</b> {plan.precautionSummary}</p>

      {done ? (
        <p className="text-muted">Done on {formatDateTime(plan.treatmentCompletedAt)}. All safety checks were confirmed.</p>
      ) : (
        <>
          <p className="emp-small"><b>Safety checklist</b></p>
          {CHECKS.map(([key, label]) => (
            <label key={key} className="emp-check">
              <input type="checkbox" checked={Boolean(checks[key])}
                onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })} />
              {label}
            </label>
          ))}
          <ErrorMessage message={error} />
          <Button className="emp-full" onClick={handleDone} disabled={saving || !allChecked}>
            {saving ? "Saving..." : "Mark treatment as done"}
          </Button>
        </>
      )}
    </Card>
  );
}

export default TreatmentCard;
