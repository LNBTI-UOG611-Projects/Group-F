// Owner: Sunera (Sub Admin). Lists inspections, with a status filter and a Cancel button.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { formatDateTime } from "./format";
import "./subAdmin.css";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "scheduled", label: "Scheduled" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function InspectionsPage() {
  const [status, setStatus] = useState("scheduled");
  const [inspections, setInspections] = useState([]);
  const [employeeNames, setEmployeeNames] = useState({}); // { "demo-employee": "Example Employee" }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [cancellingId, setCancellingId] = useState(null);
  const [success, setSuccess] = useState("");

  // Load inspections (and employee names) when the page opens,
  // when the filter changes, and after a cancel
  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const query = status ? `?status=${status}` : "";
        const [inspectionData, employeeData] = await Promise.all([
          api.get(`/api/sub-admin/inspections${query}`),
          api.get("/api/sub-admin/employees"),
        ]);
        if (!ignore) {
          setInspections(inspectionData);
          // Turn the list into a lookup: id -> name
          const names = {};
          for (const employee of employeeData) {
            names[employee.id] = employee.fullName;
          }
          setEmployeeNames(names);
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
  }, [status, reloadKey]);

  async function handleCancel(inspection) {
    const sure = window.confirm(
      "Cancel this inspection? The request will go back to Pending."
    );
    if (!sure) return;

    setCancellingId(inspection.id);
    setError("");
    setSuccess("");
    try {
      await api.patch(`/api/sub-admin/inspections/${inspection.id}/cancel`);
      setSuccess("Inspection cancelled. The request is back to Pending.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  }

  const filter = (
    <label className="sa-filter">
      Status
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        {STATUS_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Card title="Inspections" actions={filter}>
      <ErrorMessage message={error} />
      {success && <p className="sa-success" role="status">{success}</p>}

      {loading ? (
        <LoadingSpinner text="Loading inspections..." />
      ) : inspections.length === 0 ? (
        !error && <EmptyState message="No inspections with this status." />
      ) : (
        <div className="table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Scheduled for</th>
                <th>Employee</th>
                <th>Request</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {inspections.map((inspection) => (
                <tr key={inspection.id}>
                  <td>{formatDateTime(inspection.scheduledAt)}</td>
                  <td>
                    {employeeNames[inspection.assignedEmployeeId] ||
                      inspection.assignedEmployeeId}
                  </td>
                  <td>
                    <Link
                      className="sa-link"
                      to={`/sub-admin/service-requests/${inspection.requestId}`}
                    >
                      View request →
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={inspection.status} />
                  </td>
                  <td>
                    {inspection.status === "scheduled" && (
                      <Button
                        variant="secondary"
                        small
                        disabled={cancellingId === inspection.id}
                        onClick={() => handleCancel(inspection)}
                      >
                        {cancellingId === inspection.id ? "Cancelling..." : "Cancel"}
                      </Button>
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

export default InspectionsPage;