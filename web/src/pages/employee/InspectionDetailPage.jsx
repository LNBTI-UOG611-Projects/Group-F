// Owner: Sasindi (Employee). The complete card for ONE inspection:
// details, a timeline (scheduled -> started -> my updates -> completed),
// and what I can do now (Start, Add update, Complete), plus Print.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import TreatmentCard from "./TreatmentCard";
import { capitalize, formatDateTime, pestNames, serviceName } from "./format";
import "./employee.css";

const SEVERITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

// Builds the timeline list from the inspection (oldest first)
function buildTimeline(inspection) {
  const steps = [{ label: "Scheduled", time: inspection.scheduledAt }];

  if (inspection.status !== "scheduled" && inspection.status !== "cancelled") {
    // Inspections started before 12 Dec have no startedAt saved
    steps.push({ label: "Started", time: inspection.startedAt });
  }

  for (const update of inspection.progressUpdates || []) {
    steps.push({ label: "Update", time: update.createdAt, note: update.note });
  }

  if (inspection.status === "completed") {
    steps.push({ label: "Completed", time: inspection.completedAt });
  }
  if (inspection.status === "cancelled") {
    steps.push({ label: "Cancelled by the Sub Admin", time: inspection.updatedAt });
  }

  return steps;
}

// The customer's "Who is at the premises?" answers -> words
const HOUSEHOLD = [
  ["childrenPresent", "Children"],
  ["olderAdultsPresent", "Older adults"],
  ["pregnantPresent", "Someone pregnant"],
  ["petsPresent", "Pets"],
  ["foodAreasPresent", "Food areas"],
  ["breathingProblemsPresent", "Breathing problems or allergies"],
];

function InspectionDetailPage() {
  const { id } = useParams(); // the inspection ID from the address /employee/inspections/:id

  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); // only when the page cannot load
  const [saving, setSaving] = useState(false);

  const confirm = useConfirm(); // the team's confirmation pop-up
  const toast = useToast(); // the team's messages in the corner

  // Add update form
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");

  // Complete form
  const [findings, setFindings] = useState("");
  const [severity, setSeverity] = useState("");
  const [formErrors, setFormErrors] = useState({});

  // Load this inspection when the page opens
  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const data = await api.get(`/api/employee/inspections/${id}`);
        if (!ignore) setInspection(data);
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
  }, [id]);

  // scheduled -> in_progress
  async function handleStart() {
    const ok = await confirm({
      title: "Start this inspection?",
      message: "Start when you arrive at the location. The Sub Admin and customer will see it as in progress.",
      confirmLabel: "Start",
      tone: "primary",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const updated = await api.patch(`/api/employee/inspections/${id}/start`);
      setInspection(updated);
      toast.success("Inspection started. Add updates as you work, then complete it.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Add a progress note (only while in progress)
  async function handleAddUpdate(event) {
    event.preventDefault();

    const text = note.trim();
    if (text.length < 3) {
      setNoteError("Please write an update (at least 3 characters).");
      return;
    }
    setNoteError("");

    setSaving(true);
    try {
      const updated = await api.post(`/api/employee/inspections/${id}/updates`, { note: text });
      setInspection(updated);
      setNote("");
      toast.success("Update added");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  // in_progress -> completed (the server also marks the customer's request)
  async function handleComplete(event) {
    event.preventDefault(); // stop the browser reloading the page

    // Check the form in the browser first (the server checks again)
    const errors = {};
    if (findings.trim().length < 10) {
      errors.findings = "Please describe what you found (at least 10 characters).";
    }
    if (!severity) errors.severity = "Please choose a severity.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const ok = await confirm({
      title: "Complete this inspection?",
      message: "Your findings will be saved and the customer will see \"Inspection completed\". This cannot be undone.",
      confirmLabel: "Complete",
      tone: "primary",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const updated = await api.patch(`/api/employee/inspections/${id}/complete`, {
        findings,
        severity,
      });
      setInspection(updated);
      toast.success("Inspection completed. The customer can now see it.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  const backLink = (
    <Link className="emp-link emp-back" to="/employee/inspections">
      ← Back to My Inspections
    </Link>
  );

  if (loading) {
    return <LoadingSpinner text="Loading inspection..." />;
  }

  if (!inspection) {
    return (
      <>
        {backLink}
        <ErrorMessage message={error || "Inspection not found"} />
      </>
    );
  }

  const { location, request } = inspection;
  const timeline = buildTimeline(inspection);
  const household = request?.householdSafety;
  const atPremises = household ? HOUSEHOLD.filter(([key]) => household[key]).map(([, label]) => label) : [];

  return (
    <div className="emp-print-area">
      <div className="emp-toolbar emp-no-print">
        {backLink}
        <Button variant="secondary" small onClick={() => window.print()}>
          Print
        </Button>
      </div>

      <div className="emp-grid">
        {/* Where and what */}
        <Card title="Inspection" actions={<StatusBadge status={inspection.status} />}>
          <dl className="emp-details">
            <dt>Reference</dt>
            <dd>{inspection.id.slice(0, 8).toUpperCase()}</dd>

            <dt>Scheduled for</dt>
            <dd>{formatDateTime(inspection.scheduledAt)}</dd>

            <dt>Location</dt>
            <dd>{location?.name || "-"}</dd>

            <dt>Address</dt>
            <dd>{[location?.addressLine1, location?.city].filter(Boolean).join(", ") || "-"}</dd>

            <dt>Contact</dt>
            <dd>
              {location?.contactPerson || "-"}
              {location?.contactNumber && (
                <>
                  {" · "}
                  <a href={`tel:${location.contactNumber}`}>{location.contactNumber}</a>
                </>
              )}
            </dd>

            <dt>Service</dt>
            <dd>{serviceName(request?.serviceCategoryId)}</dd>

            <dt>Pests</dt>
            <dd>{pestNames(request?.pestCategoryIds)}</dd>

            <dt>Priority</dt>
            <dd className={request?.priority === "high" ? "emp-high" : ""}>
              {capitalize(request?.priority)}
            </dd>

            <dt>Problem</dt>
            <dd>{request?.description || "-"}</dd>

            <dt>At the premises</dt>
            <dd className={atPremises.length ? "emp-high" : ""}>
              {household ? (atPremises.length ? atPremises.join(", ") : "None of the listed groups") : "-"}
              {household?.otherConcerns && <span className="text-muted"> · {household.otherConcerns}</span>}
            </dd>
          </dl>
        </Card>

        {/* What happened so far */}
        <Card title="Timeline">
          <ol className="emp-timeline">
            {timeline.map((step, index) => (
              <li key={index} className="emp-timeline-item">
                <p className="emp-timeline-label">{step.label}</p>
                <p className="text-muted">{step.time ? formatDateTime(step.time) : "Time not recorded"}</p>
                {step.note && <p className="emp-timeline-note">{step.note}</p>}
              </li>
            ))}
          </ol>
        </Card>

        {/* What I can do now depends on the status */}
        {inspection.status === "scheduled" && (
          <Card title="Ready to start?" className="emp-no-print">
            <p className="text-muted">Press Start when you arrive at the location.</p>
            <Button className="emp-full" onClick={handleStart} disabled={saving}>
              {saving ? "Starting..." : "Start inspection"}
            </Button>
          </Card>
        )}

        {inspection.status === "in_progress" && (
          <Card title="Add an update" className="emp-no-print">
            <form onSubmit={handleAddUpdate} noValidate>
              <div className="field">
                <label htmlFor="note">What are you doing now?</label>
                <textarea
                  id="note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Checked the kitchen, droppings found near the store room"
                  aria-invalid={noteError ? "true" : undefined}
                />
                {noteError && <p className="field-error">{noteError}</p>}
              </div>
              <Button type="submit" variant="secondary" className="emp-full" disabled={saving}>
                {saving ? "Saving..." : "Add update"}
              </Button>
            </form>
          </Card>
        )}

        {inspection.status === "in_progress" && (
          <Card title="Complete inspection" className="emp-no-print">
            <form onSubmit={handleComplete} noValidate>
              <div className="field">
                <label htmlFor="findings">Findings</label>
                <textarea
                  id="findings"
                  rows={5}
                  maxLength={2000}
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder="What did you find? Where? How bad is it?"
                  aria-invalid={formErrors.findings ? "true" : undefined}
                />
                {formErrors.findings && <p className="field-error">{formErrors.findings}</p>}
              </div>

              <div className="field">
                <label htmlFor="severity">Severity</label>
                <select
                  id="severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  aria-invalid={formErrors.severity ? "true" : undefined}
                >
                  <option value="">Choose...</option>
                  {SEVERITIES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {formErrors.severity && <p className="field-error">{formErrors.severity}</p>}
              </div>

              <Button type="submit" className="emp-full" disabled={saving}>
                {saving ? "Saving..." : "Complete inspection"}
              </Button>
            </form>
          </Card>
        )}

        {inspection.status === "completed" && (
          <Card title="Result">
            <dl className="emp-details">
              <dt>Completed</dt>
              <dd>{formatDateTime(inspection.completedAt)}</dd>

              <dt>Severity</dt>
              <dd className={inspection.severity === "high" ? "emp-high" : ""}>
                {capitalize(inspection.severity)}
              </dd>

              <dt>Findings</dt>
              <dd className="emp-findings">{inspection.findings}</dd>
            </dl>
          </Card>
        )}

        {/* After the inspection: the treatment plan, the customer's answer and the safety checklist */}
        {inspection.status === "completed" && (
          <TreatmentCard inspectionId={id} plan={inspection.treatmentPlan} onUpdated={setInspection} />
        )}
      </div>
    </div>
  );
}

export default InspectionDetailPage;