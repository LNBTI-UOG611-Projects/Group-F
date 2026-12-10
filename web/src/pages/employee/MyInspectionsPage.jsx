// Owner: Sasindi (Employee). My Inspections: every inspection the Sub Admin assigned to me.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { formatDateTime, serviceName, pestNames } from "./format";
import "./employee.css";

// Which inspections each filter option shows
const FILTERS = [
  { value: "todo", label: "To do", statuses: ["scheduled", "in_progress"] },
  { value: "completed", label: "Completed", statuses: ["completed"] },
  { value: "all", label: "All", statuses: null }, // null = every status
];

function MyInspectionsPage() {
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("todo");

  // Load my inspections once, when the page opens
  useEffect(() => {
    let ignore = false; // stops updates if the page closes before the answer arrives

    async function load() {
      try {
        const data = await api.get("/api/employee/inspections");
        if (!ignore) setInspections(data);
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

  // Filter in the browser (the server already sorted them, earliest first)
  const selected = FILTERS.find((option) => option.value === filter);
  const shown = selected.statuses
    ? inspections.filter((inspection) => selected.statuses.includes(inspection.status))
    : inspections;

  const filterControl = (
    <label className="emp-filter">
      Show
      <select value={filter} onChange={(e) => setFilter(e.target.value)}>
        {FILTERS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Card title="My Inspections" actions={filterControl}>
      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner text="Loading your inspections..." />
      ) : shown.length === 0 ? (
        !error && <EmptyState message="No inspections here. New ones appear when the Sub Admin assigns them to you." />
      ) : (
        <ul className="emp-list">
          {shown.map((inspection) => (
            <li key={inspection.id}>
              <Link className="emp-item" to={`/employee/inspections/${inspection.id}`}>
                <div className="emp-item-top">
                  <span className="emp-item-date">{formatDateTime(inspection.scheduledAt)}</span>
                  <StatusBadge status={inspection.status} />
                </div>

                <p className="emp-item-title">
                  {inspection.location?.name || "Location not found"}
                </p>
                <p className="text-muted">
                  {[inspection.location?.addressLine1, inspection.location?.city]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p className="text-muted">
                  {serviceName(inspection.request?.serviceCategoryId)} ·{" "}
                  {pestNames(inspection.request?.pestCategoryIds)}
                </p>

                <div className="emp-item-bottom">
                  {inspection.request?.priority === "high" ? (
                    <span className="emp-high">High priority</span>
                  ) : (
                    <span />
                  )}
                  <span className="emp-link">Open →</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default MyInspectionsPage;