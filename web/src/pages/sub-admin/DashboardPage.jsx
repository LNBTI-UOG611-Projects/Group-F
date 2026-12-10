// Owner: Sunera (Sub Admin). Overview: counts, upcoming inspections and new requests.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import Card from "../../components/common/Card";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { capitalize, formatDateTime, serviceName } from "./format";
import "./subAdmin.css";

function DashboardPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [employeeNames, setEmployeeNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        // Three calls at the same time: all requests, scheduled inspections, employees
        const [requestData, inspectionData, employeeData] = await Promise.all([
          api.get("/api/sub-admin/service-requests"),
          api.get("/api/sub-admin/inspections?status=scheduled"),
          api.get("/api/sub-admin/employees"),
        ]);
        if (!ignore) {
          setRequests(requestData);
          setInspections(inspectionData);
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
  }, []);

  if (loading) {
    return <LoadingSpinner text="Loading dashboard..." />;
  }

  // Counts worked out from the lists we already have
  const pending = requests.filter((r) => r.status === "pending");
  const highPending = pending.filter((r) => r.priority === "high");
  const completed = requests.filter((r) => r.status === "inspection_completed");

  // Already sorted by the server: requests newest first, inspections soonest first
  const newestPending = pending.slice(0, 5);
  const nextInspections = inspections.slice(0, 5);

  return (
    <>
      <p className="sa-welcome">Welcome back, {user?.email}</p>
      <ErrorMessage message={error} />

      <div className="grid-cards sa-stats">
        <StatCard label="Pending requests" value={pending.length} icon="R" tone="accent" />
        <StatCard label="High priority pending" value={highPending.length} icon="!" tone="secondary" />
        <StatCard label="Inspections scheduled" value={inspections.length} icon="I" tone="primary" />
        <StatCard label="Inspections completed" value={completed.length} icon="✓" tone="primary" />
      </div>

      <div className="sa-grid">
        <Card
          title="New requests"
          actions={
            <Link className="sa-link" to="/sub-admin/service-requests">
              View all →
            </Link>
          }
        >
          {newestPending.length === 0 ? (
            <EmptyState message="No pending requests. All caught up!" />
          ) : (
            <div className="table-wrap">
              <table className="sa-table">
                <tbody>
                  {newestPending.map((request) => (
                    <tr key={request.id}>
                      <td>{serviceName(request.serviceCategoryId)}</td>
                      <td className={request.priority === "high" ? "sa-high" : ""}>
                        {capitalize(request.priority)}
                      </td>
                      <td>
                        <Link
                          className="sa-link"
                          to={`/sub-admin/service-requests/${request.id}`}
                        >
                          Schedule →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="Upcoming inspections"
          actions={
            <Link className="sa-link" to="/sub-admin/inspections">
              View all →
            </Link>
          }
        >
          {nextInspections.length === 0 ? (
            <EmptyState message="No inspections scheduled." />
          ) : (
            <div className="table-wrap">
              <table className="sa-table">
                <tbody>
                  {nextInspections.map((inspection) => (
                    <tr key={inspection.id}>
                      <td>{formatDateTime(inspection.scheduledAt)}</td>
                      <td>
                        {employeeNames[inspection.assignedEmployeeId] ||
                          inspection.assignedEmployeeId}
                      </td>
                      <td>
                        <StatusBadge status={inspection.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

export default DashboardPage;