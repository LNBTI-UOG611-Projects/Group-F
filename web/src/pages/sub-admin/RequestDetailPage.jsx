// Owner: Sunera (Sub Admin). One service request + the "Schedule inspection" form.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import {
  capitalize,
  formatDateTime,
  pestNames,
  serviceName,
  toInputValue,
} from "./format";
import "./subAdmin.css";

function RequestDetailPage() {
  const { id } = useParams(); // the :id part of the address

  const [request, setRequest] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0); // +1 = load again

  // Form fields
  const [employeeId, setEmployeeId] = useState("");
    const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");

  // Load the request and the employees together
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
        if (!ignore) {
          setRequest(requestData);
          setEmployees(employeeData);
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

  async function handleSchedule(event) {
    event.preventDefault();
    setFormError("");
    setSuccess("");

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
      // "2026-12-12T10:00" from the form -> Colombo time for the server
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
      setSuccess("Inspection scheduled. The employee can now see it.");
      setEmployeeId("");
      setDate("");
      setTime("");
      setReloadKey((key) => key + 1); // show the new status
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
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

  return (
    <>
      {backLink}
      <ErrorMessage message={error} />
      {success && <p className="sa-success" role="status">{success}</p>}

      <div className="sa-grid">
        <Card title="Request" actions={<StatusBadge status={request.status} />}>
          <dl className="sa-details">
            <dt>Service</dt>
            <dd>{serviceName(request.serviceCategoryId)}</dd>
            <dt>Pests</dt>
            <dd>{pestNames(request.pestCategoryIds)}</dd>
            <dt>Priority</dt>
            <dd className={request.priority === "high" ? "sa-high" : ""}>
              {capitalize(request.priority)}
            </dd>
            <dt>Description</dt>
            <dd>{request.description || "-"}</dd>
            <dt>Received</dt>
            <dd>{formatDateTime(request.createdAt)}</dd>
          </dl>
        </Card>

        <Card title="Customer and location">
          <dl className="sa-details">
            <dt>Customer</dt>
            <dd>{customer?.organizationName || customer?.displayName || "-"}</dd>
            <dt>Phone</dt>
            <dd>{customer?.contactNumber || "-"}</dd>
            <dt>Location</dt>
            <dd>{location?.name || "-"}</dd>
            <dt>Address</dt>
            <dd>
              {location ? `${location.addressLine1}, ${location.city}` : "-"}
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

      {request.status === "pending" && (
        <Card title="Schedule inspection">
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
    </>
  );
}

export default RequestDetailPage;