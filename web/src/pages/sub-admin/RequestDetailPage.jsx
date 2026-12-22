// Owner: Sunera (Sub Admin). One service request: details, the customer's
// preferences and photos, the "Schedule inspection" form and "Cancel request".
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import TreatmentPlanCard from "./TreatmentPlanCard";
import QuotationCard from "./QuotationCard";
import { useConfirm, useToast } from "../../components/common/feedback";
import {
  capitalize,
  contactMethodName,
  formatDateTime,
  pestLabel,
  preferredDays,
  preferredTimes,
  serviceLabel,
  toInputValue,
} from "./format";
import "./subAdmin.css";

function RequestDetailPage() {
  const { id } = useParams(); // the :id part of the address
  const confirm = useConfirm(); // our in-app pop-up (instead of the browser's)
  const toast = useToast(); // short messages in the corner

  const [request, setRequest] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [photoError, setPhotoError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0); // +1 = load again

  // Form fields
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  // Load the request and the employees, then the photos if there are any
  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [requestData, employeeData] = await Promise.all([
          api.get(`/api/sub-admin/service-requests/${id}`),
          api.get("/api/sub-admin/employees"),
        ]);
        if (ignore) return;
        setRequest(requestData);
        setEmployees(employeeData);

        if (requestData.photoCount > 0) {
          try {
            const photoData = await api.get(`/api/sub-admin/service-requests/${id}/photos`);
            if (!ignore) setPhotos(photoData);
          } catch (err) {
            // Photos are extra: the rest of the page still works without them
            if (!ignore) setPhotoError(err.message);
          }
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
  }, [id, reloadKey]);

  // Fill the form with the customer's preferred day and start time
  function applyPreference() {
    const today = toInputValue(new Date()).slice(0, 10);
    const start = request.preferredStartDate;
    setDate(start && start >= today ? start : today);
    setTime(request.preferredTimeFrom || "");
  }

  async function handleSchedule(event) {
    event.preventDefault();
    setFormError("");

    if (!employeeId || !date || !time) {
      setFormError("Please choose an employee, a date and a time.");
      return;
    }

    // Join the two fields: "2026-12-12" + "10:00" -> "2026-12-12T10:00"
    const when = `${date}T${time}`;
    if (when <= toInputValue(new Date())) {
      setFormError("Please choose a date and time in the future.");
      return;
    }

    setSaving(true);
    try {
      // The server checks again that the request is still pending
      // (the customer may have cancelled or edited it a moment ago)
      const inspection = await api.post("/api/sub-admin/inspections", {
        requestId: id,
        employeeId,
        scheduledAt: `${when}:00+05:30`,
      });
      // Show the new status straight away (the reload below confirms it)
      setRequest((current) => ({
        ...current,
        status: "inspection_scheduled",
        inspectionId: inspection.id,
      }));
      toast.success("Inspection scheduled. The employee can now see it.");
      setEmployeeId("");
      setDate("");
      setTime("");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setFormError(err.message);
      setReloadKey((key) => key + 1); // e.g. the customer cancelled: show the real status
    } finally {
      setSaving(false);
    }
  }

  // The customer phoned the office to cancel
  async function handleCancelRequest() {
        const sure = await confirm({
      title: "Cancel this service request?",
      message: "Do this only when the customer has asked to cancel. A scheduled inspection is cancelled too.",
      confirmLabel: "Cancel request",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!sure) return;

    setCancelling(true);
    setError("");
    try {
      await api.patch(`/api/sub-admin/service-requests/${id}/cancel`);
      setRequest((current) => ({ ...current, status: "cancelled" }));
      toast.success("Service request cancelled.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  }

  const backLink = (
    <Link className="sa-link sa-back" to="/sub-admin/service-requests">
      ← Back to service requests
    </Link>
  );

  if (loading && !request) {
    return <LoadingSpinner text="Loading request..." />;
  }

  if (error && !request) {
    return (
      <>
        {backLink}
        <ErrorMessage message={error} />
      </>
    );
  }

  const { customer, location } = request;
  const hasPreference = Boolean(request.preferredStartDate || request.preferredTimeFrom);
  const hasMap =
    typeof location?.latitude === "number" && typeof location?.longitude === "number";
  const canCancel = ["pending", "inspection_scheduled"].includes(request.status);

  return (
    // sa-stack puts the same space between every card on this page
    <div className="sa-stack">
      {backLink}
      <ErrorMessage message={error} />

      <div className="sa-grid">
        <Card title="Request" actions={<StatusBadge status={request.status} />}>
          <dl className="sa-details">
            <dt>Service</dt>
            <dd>{serviceLabel(request)}</dd>
            <dt>Pests</dt>
            <dd>{pestLabel(request)}</dd>
            <dt>Priority</dt>
            <dd className={request.priority === "high" ? "sa-high" : ""}>
              {capitalize(request.priority)}
            </dd>
            <dt>Description</dt>
            <dd>{request.description || "-"}</dd>
            <dt>Floor</dt>
            <dd>{request.floorNumber || "-"}</dd>
            <dt>Preferred days</dt>
            <dd>{preferredDays(request)}</dd>
            <dt>Preferred time</dt>
            <dd>{preferredTimes(request)}</dd>
            <dt>Received</dt>
            <dd>{formatDateTime(request.createdAt)}</dd>
          </dl>
        </Card>

        <Card title="Customer and location">
          <dl className="sa-details">
            <dt>Customer</dt>
            <dd>{customer?.organizationName || customer?.displayName || "-"}</dd>
            <dt>Contact person</dt>
            <dd>{customer?.contactPerson || "-"}</dd>
            <dt>Phone</dt>
            <dd>{customer?.contactNumber || "-"}</dd>
            <dt>Other phone</dt>
            <dd>{customer?.alternateNumber || "-"}</dd>
            <dt>Prefers</dt>
            <dd>{customer?.preferredContactMethod ? contactMethodName(customer.preferredContactMethod) : "-"}</dd>
            <dt>Location</dt>
            <dd>
              {location?.name || "-"}
              {location?.status === "archived" ? " (archived)" : ""}
            </dd>
            <dt>Address</dt>
            <dd>
              {location ? `${location.addressLine1}, ${location.city}` : "-"}
              {hasMap && (
                <>
                  {" · "}
                  <a
                    className="sa-link"
                    href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=18/${location.latitude}/${location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open map
                  </a>
                </>
              )}
            </dd>
            <dt>Site contact</dt>
            <dd>
              {location?.contactPerson || "-"}
              {location?.contactNumber ? ` (${location.contactNumber})` : ""}
            </dd>
            <dt>Notes</dt>
            <dd>{location?.notes || "-"}</dd>
          </dl>
        </Card>
      </div>

      {request.photoCount > 0 && (
        <Card title={`Photos from the customer (${request.photoCount})`}>
          <ErrorMessage message={photoError} />
          <div className="sa-photos">
            {photos.map((photo, index) => (
              <img key={photo.id} src={photo.src} alt={`Customer photo ${index + 1}`} />
            ))}
          </div>
        </Card>
      )}

      {request.status === "pending" && (
        <Card title="Schedule inspection">
          {hasPreference && (
            <div className="sa-preference">
              <span>
                Customer prefers <strong>{preferredDays(request)}</strong>, <strong>{preferredTimes(request)}</strong>
              </span>
              <Button variant="secondary" small onClick={applyPreference}>
                Use this
              </Button>
            </div>
          )}

          <form className="sa-form" onSubmit={handleSchedule} noValidate>
            <div className="field">
              <label htmlFor="employee">Employee</label>
              <select
                id="employee"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              >
                <option value="">Choose an employee</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.fullName} ({employee.employeeCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="sa-row">
              <div className="field">
                <label htmlFor="date">Date</label>
                <input
                  id="date"
                  type="date"
                  value={date}
                  min={toInputValue(new Date()).slice(0, 10)}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="time">Time</label>
                <input
                  id="time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>

            <ErrorMessage message={formError} />

            <Button type="submit" disabled={saving}>
              {saving ? "Scheduling..." : "Schedule inspection"}
            </Button>
          </form>
        </Card>
      )}

      {request.status === "inspection_scheduled" && (
        <Card title="Inspection">
          <p>An inspection is scheduled for this request.</p>
          <Link className="sa-link" to="/sub-admin/inspections">
            Go to Inspections →
          </Link>
        </Card>
      )}

      {/* What the employee found at the site (saved when they completed the inspection) */}
      {request.inspection?.status === "completed" && (
        <Card title="Inspection findings">
          <dl className="sa-details">
            <dt>Severity</dt>
            <dd className={request.inspection.severity === "high" ? "sa-high" : ""}>
              {capitalize(request.inspection.severity)}
            </dd>
            <dt>Completed</dt>
            <dd>{formatDateTime(request.inspection.completedAt)}</dd>
            <dt>Findings</dt>
            <dd className="sa-pre">{request.inspection.findings || "-"}</dd>
          </dl>
        </Card>
      )}

      {/* After the employee completes the inspection: choose chemicals and ask the customer */}
      {request.status === "inspection_completed" && request.inspectionId && (
        <TreatmentPlanCard request={request} />
      )}

      {/* The price, sent together with the plan (it doesn't depend on the plan) */}
      {request.status === "inspection_completed" && request.inspectionId && (
        <QuotationCard request={request} />
      )}

      {canCancel && (
        <div className="sa-cancel-request">
          <span>Customer phoned to cancel?</span>
          <Button variant="danger" small disabled={cancelling} onClick={handleCancelRequest}>
            {cancelling ? "Cancelling..." : "Cancel request"}
          </Button>
        </div>
      )}
    </div>
  );
}

export default RequestDetailPage;