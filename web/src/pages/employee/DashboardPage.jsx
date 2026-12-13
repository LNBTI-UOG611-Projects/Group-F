// Owner: Sasindi (Employee). Dashboard: the employee's home page.
// Today's work at a glance: counts, the next inspection to do, today's list and quick links.
// Uses the same two endpoints as the other pages, so no new backend is needed.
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
import { capitalize, formatDateTime, pestNames, serviceName, todayInColombo } from "./format";
import "./employee.css";

// "Good morning" / "Good afternoon" / "Good evening" from the current hour
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning,";
  if (hour < 17) return "Good afternoon,";
  return "Good evening,";
}

// The Sri Lanka date (YYYY-MM-DD) of a time like "2026-12-12T04:30:00.000Z"
function colomboDate(iso) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

function DashboardPage() {
  const { user } = useAuth();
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

  const today = todayInColombo();

  // The server already sorts inspections by scheduledAt (earliest first)
  const toDo = inspections.filter((i) => i.status === "scheduled" || i.status === "in_progress");
  const inProgress = toDo.filter((i) => i.status === "in_progress");
  const todays = toDo.filter((i) => colomboDate(i.scheduledAt) === today);
  const pendingLeave = leaveRequests.filter((r) => r.status === "pending").length;

  // Finish what I started first, otherwise the earliest scheduled one
  const next = inProgress[0] || toDo[0] || null;

  return (
    <>
      <section className="emp-welcome emp-section">
        <p className="emp-greeting">{greeting()}</p>
        <h2 className="emp-welcome-name">{user?.email || "Employee"}</h2>
        <p className="text-muted">Here is your work for today.</p>
      </section>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner text="Loading your dashboard..." />
      ) : (
        <>
          <div className="grid-cards emp-section">
            <StatCard label="Today's inspections" value={todays.length} icon="T" tone="primary" />
            <StatCard label="To do" value={toDo.length} icon="✓" tone="accent" />
            <StatCard label="In progress" value={inProgress.length} icon="▶" tone="secondary" />
            <StatCard label="Pending leave requests" value={pendingLeave} icon="L" tone="primary" />
          </div>

          <div className="emp-grid">
            {/* The one inspection to do next */}
            <Card title="Next inspection" actions={next && <StatusBadge status={next.status} />}>
              {!next ? (
                <EmptyState message="Nothing to do right now. New inspections appear when the Sub Admin assigns them to you." />
              ) : (
                <>
                  <p className="emp-item-date">{formatDateTime(next.scheduledAt)}</p>
                  <p className="emp-item-title">{next.location?.name || "Location not found"}</p>
                  <p className="text-muted">
                    {[next.location?.addressLine1, next.location?.city].filter(Boolean).join(", ")}
                  </p>
                  <p className="text-muted">
                    {serviceName(next.request?.serviceCategoryId)} ·{" "}
                    {pestNames(next.request?.pestCategoryIds)}
                  </p>
                  <p className={next.request?.priority === "high" ? "emp-high" : "text-muted"}>
                    {capitalize(next.request?.priority)} priority
                  </p>
                  <Link className="btn btn-primary emp-full emp-button-link" to={`/employee/inspections/${next.id}`}>
                    {next.status === "in_progress" ? "Continue inspection" : "Open inspection"}
                  </Link>
                </>
              )}
            </Card>

            {/* Everything scheduled for today */}
            <Card title="Today">
              {todays.length === 0 ? (
                <EmptyState message="No inspections scheduled for today." />
              ) : (
                <ul className="emp-list">
                  {todays.map((inspection) => (
                    <li key={inspection.id}>
                      <Link className="emp-item" to={`/employee/inspections/${inspection.id}`}>
                        <div className="emp-item-top">
                          <span className="emp-item-date">{formatDateTime(inspection.scheduledAt)}</span>
                          <StatusBadge status={inspection.status} />
                        </div>
                        <p className="emp-item-title">{inspection.location?.name || "Location not found"}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Shortcuts */}
            <Card title="Quick links">
              <ul className="emp-list">
                <li>
                  <Link className="emp-item emp-quick" to="/employee/inspections">
                    <span>All my inspections</span>
                    <span className="emp-link">→</span>
                  </Link>
                </li>
                <li>
                  <Link className="emp-item emp-quick" to="/employee/leave-requests">
                    <span>Request leave</span>
                    <span className="emp-link">→</span>
                  </Link>
                </li>
                <li>
                  <Link className="emp-item emp-quick" to="/employee/history">
                    <span>My work history</span>
                    <span className="emp-link">→</span>
                  </Link>
                </li>
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

export default DashboardPage;