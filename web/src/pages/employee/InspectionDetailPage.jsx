// Owner: Sasindi (Employee). One inspection: details, a Start button, then a Complete form.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { capitalize, formatDateTime, pestNames, serviceName } from "./format";
import "./employee.css";

const SEVERITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

function InspectionDetailPage() {
  const { id } = useParams(); // the inspection ID from the address /employee/inspections/:id

  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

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
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await api.patch(`/api/employee/inspections/${id}/start`);
      setInspection(updated);
      setSuccess("Inspection started. Fill in your findings when you finish.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // in_progress -> completed (the server also marks the customer's request)
  async function handleComplete(event) {
    event.preventDefault(); // stop the browser reloading the page

    // Check the form in the browser first (the server checks again)
    const errors = {};
    if (!findings.trim()) errors.findings = "Please write what you found.";
    if (!severity) errors.severity = "Please choose a severity.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const sure = window.confirm(
      "Complete this inspection? The customer will see it as completed."
    );
    if (!sure) return;

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await api.patch(`/api/employee/inspections/${id}/complete`, {
        findings,
        severity,
      });
      setInspection(updated);
      setSuccess("Inspection completed. The customer can now see \"Inspection completed\".");
    } catch (err) {
      setError(err.message);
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

  return (
    <>
      {backLink}
      <ErrorMessage message={error} />
      {success && (
        <p className="emp-success" role="status">
          {success}
        </p>
      )}

      <div className="emp-grid">
        {/* Where and what */}
        <Card title="Inspection" actions={<StatusBadge status={inspection.status} />}>
          <dl className="emp-details">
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
          </dl>
        </Card>

        {/* What I can do now depends on the status */}
        {inspection.status === "scheduled" && (
          <Card title="Ready to start?">
            <p className="text-muted">Press Start when you arrive at the location.</p>
            <Button className="emp-full" onClick={handleStart} disabled={saving}>
              {saving ? "Starting..." : "Start inspection"}
            </Button>
          </Card>
        )}

        {inspection.status === "in_progress" && (
          <Card title="Complete inspection">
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

        {inspection.status === "cancelled" && (
          <Card title="Cancelled">
            <p className="text-muted">The Sub Admin cancelled this inspection.</p>
          </Card>
        )}
      </div>
    </>
  );
}

export default InspectionDetailPage;