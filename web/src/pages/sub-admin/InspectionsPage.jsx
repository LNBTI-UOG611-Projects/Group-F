// Owner: Sunera (Sub Admin). Lists inspections, with a status filter,
// an Edit button (change employee or date/time) and a Cancel button.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { formatDateTime, toInputValue } from "./format";
import "./subAdmin.css";
import { useConfirm, useToast } from "../../components/common/feedback";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "scheduled", label: "Scheduled" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function InspectionsPage() {
  const confirm = useConfirm(); // our in-app pop-up (instead of the browser's)
  const toast = useToast(); // short messages in the corner
  const [status, setStatus] = useState("scheduled");
  const [inspections, setInspections] = useState([]);
  const [employees, setEmployees] = useState([]); // [{ id, fullName, employeeCode }]
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [cancellingId, setCancellingId] = useState(null);

  // Edit mode: only one row can be edited at a time
  const [editingId, setEditingId] = useState(null);
  const [editEmployeeId, setEditEmployeeId] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [saving, setSaving] = useState(false);

  // Load inspections (and employees) when the page opens,
  // when the filter changes, and after a change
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
  }, [status, reloadKey]);

  // id -> name, to show names in the table
  function employeeName(id) {
    const employee = employees.find((e) => e.id === id);
    return employee ? employee.fullName : id;
  }

  // Open edit mode for a row, with its current values filled in
  function startEdit(inspection) {
    const current = toInputValue(new Date(inspection.scheduledAt)); // "2026-12-12T10:00"
    setEditingId(inspection.id);
    setEditEmployeeId(inspection.assignedEmployeeId);
    setEditDate(current.slice(0, 10)); // "2026-12-12"
    setEditTime(current.slice(11, 16)); // "10:00"
    setError("");
    
  }

  function stopEdit() {
    setEditingId(null);
  }

  async function handleSave(inspection) {
    setError("");
    

    if (!editEmployeeId || !editDate || !editTime) {
      setError("Please choose an employee, a date and a time.");
      return;
    }

    const when = `${editDate}T${editTime}`;
    if (when <= toInputValue(new Date())) {
      setError("Please choose a date and time in the future.");
      return;
    }

    setSaving(true);
    try {
      await api.patch(`/api/sub-admin/inspections/${inspection.id}`, {
        employeeId: editEmployeeId,
        scheduledAt: `${when}:00+05:30`,
      });
      toast.success("Inspection updated.");
      setEditingId(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(inspection) {
        const sure = await confirm({
      title: "Cancel this inspection?",
      message: "The request will go back to Pending, so you can schedule it again.",
      confirmLabel: "Cancel inspection",
      cancelLabel: "Keep it",
      tone: "danger",
    });     
    if (!sure) return;

    setCancellingId(inspection.id);
    setError("");
  
    try {
      await api.patch(`/api/sub-admin/inspections/${inspection.id}/cancel`);
      toast.success("Inspection cancelled. The request is back to Pending.");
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
      <select
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          setEditingId(null);
        }}
      >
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
              {inspections.map((inspection) =>
                editingId === inspection.id ? (
                  // ---------- Row in edit mode ----------
                  <tr key={inspection.id}>
                    <td>
                      <div className="sa-edit-when">
                        <input
                          type="date"
                          aria-label="Date"
                          value={editDate}
                          min={toInputValue(new Date()).slice(0, 10)}
                          onChange={(e) => setEditDate(e.target.value)}
                        />
                        <input
                          type="time"
                          aria-label="Time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                        />
                      </div>
                    </td>
                    <td>
                      <select
                        className="sa-edit-select"
                        aria-label="Employee"
                        value={editEmployeeId}
                        onChange={(e) => setEditEmployeeId(e.target.value)}
                      >
                        {employees.map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {employee.fullName} ({employee.employeeCode})
                          </option>
                        ))}
                      </select>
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
                      <div className="sa-actions">
                        <Button small disabled={saving} onClick={() => handleSave(inspection)}>
                          {saving ? "Saving..." : "Save"}
                        </Button>
                        <Button variant="ghost" small disabled={saving} onClick={stopEdit}>
                          Discard
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  // ---------- Normal row ----------
                  <tr key={inspection.id}>
                    <td>{formatDateTime(inspection.scheduledAt)}</td>
                    <td>{employeeName(inspection.assignedEmployeeId)}</td>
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
                        <div className="sa-actions">
                          <Button
                            variant="secondary"
                            small
                            disabled={editingId !== null}
                            onClick={() => startEdit(inspection)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            small
                            disabled={cancellingId === inspection.id || editingId !== null}
                            onClick={() => handleCancel(inspection)}
                          >
                            {cancellingId === inspection.id ? "Cancelling..." : "Cancel"}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default InspectionsPage;