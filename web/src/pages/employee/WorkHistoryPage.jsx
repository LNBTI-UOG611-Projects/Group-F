// Owner: Sasindi (Employee). Work History: my employee record.
// Totals, every inspection I completed (each opens its full card), and my leave history.
// Uses the same two endpoints as the other pages, so no new backend is needed.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import {
  capitalize,
  formatDate,
  formatDateTime,
  leaveCategoryName,
  leaveTypeName,
  pestNames,
  serviceName,
} from "./format";
import "./employee.css";

// How many days a leave request covers: half day = 0.5, multiple days = every day from start to end
function leaveDays(request) {
  if (request.leaveType === "half_day") return 0.5;
  if (request.leaveType === "one_day") return 1;
  const start = Date.parse(`${request.startDate}T00:00:00Z`);
  const end = Date.parse(`${request.endDate}T00:00:00Z`);
  return Math.round((end - start) / 86400000) + 1;
}

// First part of a long text, e.g. findings in a list
function shorten(text, length = 140) {
  if (!text) return "";
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function WorkHistoryPage() {
  const [inspections, setInspections] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load my inspections and my leave requests together
  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const [inspectionData, leaveData] = await Promise.all([
          api.get("/api/employee/inspections"),
          api.get("/api/employee/leave-requests"),
        ]);
        if (!ignore) {
          setInspections(inspectionData);
          setLeaveRequests(leaveData);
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
  }, []);

  if (loading) {
    return <LoadingSpinner text="Loading your work history..." />;
  }

  // Completed inspections, newest first
  const completed = inspections
    .filter((inspection) => inspection.status === "completed")
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));

  // Totals for the cards at the top
  const highSeverity = completed.filter((inspection) => inspection.severity === "high").length;
  const updatesWritten = inspections.reduce(
    (total, inspection) => total + (inspection.progressUpdates?.length || 0),
    0
  );
  const approvedDays = leaveRequests
    .filter((request) => request.status === "approved")
    .reduce((total, request) => total + leaveDays(request), 0);

  // Leave history, latest dates first
  const leaveHistory = [...leaveRequests].sort((a, b) =>
    String(b.startDate).localeCompare(String(a.startDate))
  );

  return (
    <>
      <ErrorMessage message={error} />

      <div className="grid-cards emp-section">
        <StatCard label="Inspections completed" value={completed.length} icon="✓" tone="primary" />
        <StatCard label="High severity findings" value={highSeverity} icon="!" tone="secondary" />
        <StatCard label="Progress updates written" value={updatesWritten} icon="✎" tone="accent" />
        <StatCard label="Leave days approved" value={approvedDays} icon="L" tone="primary" />
      </div>

      <div className="emp-grid">
        {/* Every inspection I completed */}
        <Card title="Completed inspections">
          {completed.length === 0 ? (
            !error && <EmptyState message="No completed inspections yet." />
          ) : (
            <ul className="emp-list">
              {completed.map((inspection) => (
                <li key={inspection.id}>
                  <Link className="emp-item" to={`/employee/inspections/${inspection.id}`}>
                    <div className="emp-item-top">
                      <span className="emp-item-date">
                        Completed {formatDateTime(inspection.completedAt)}
                      </span>
                      <span className={inspection.severity === "high" ? "emp-high" : "text-muted"}>
                        {capitalize(inspection.severity)} severity
                      </span>
                    </div>

                    <p className="emp-item-title">{inspection.location?.name || "Location not found"}</p>
                    <p className="text-muted">
                      {serviceName(inspection.request?.serviceCategoryId)} ·{" "}
                      {pestNames(inspection.request?.pestCategoryIds)}
                    </p>
                    <p>{shorten(inspection.findings)}</p>

                    <div className="emp-item-bottom">
                      <span className="text-muted">
                        {inspection.progressUpdates?.length || 0} update(s)
                      </span>
                      <span className="emp-link">View full card →</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* All my leave, with its result */}
        <Card title="Leave history">
          {leaveHistory.length === 0 ? (
            !error && <EmptyState message="No leave requests yet." />
          ) : (
            <ul className="emp-list">
              {leaveHistory.map((request) => (
                <li key={request.id} className="emp-item">
                  <div className="emp-item-top">
                    <span className="emp-item-date">
                      {request.startDate === request.endDate
                        ? formatDate(request.startDate)
                        : `${formatDate(request.startDate)} – ${formatDate(request.endDate)}`}
                    </span>
                    <StatusBadge status={request.status} />
                  </div>
                  <p className="emp-item-title">
                    {leaveCategoryName(request.leaveCategory)} · {leaveTypeName(request.leaveType)}
                  </p>
                  <p className="text-muted">
                    {leaveDays(request)} day(s) · {request.reason}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

export default WorkHistoryPage;