// Owner: Dulni (Customer). Dashboard: my counts, recent requests and quick actions.
// Data comes from my backend: /api/customers/locations and /api/customers/service-requests.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { getServiceLabel, getStatusLabel, formatDateTime } from "./requestOptions";
import "./customer.css";

function CustomerDashboard() {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load my locations and requests once when the page opens
  useEffect(() => {
    let ignore = false;

    Promise.all([
      api.get("/api/customers/locations"),
      api.get("/api/customers/service-requests"),
    ])
      .then(([locationData, requestData]) => {
        if (!ignore) {
          setLocations(locationData);
          setRequests(requestData);
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  if (loading) {
    return <LoadingSpinner text="Loading your dashboard..." />;
  }

  // Counts for the four cards (status codes from INTERIM_PLAN section 3)
  const countByStatus = (status) => requests.filter((request) => request.status === status).length;
  const activeLocationCount = locations.filter((location) => location.status === "active").length;

  return (
    <div className="cu-page">
      <ErrorMessage message={error} />

      <div className="grid-cards">
        <StatCard label="Service locations" value={activeLocationCount} icon="L" tone="primary" />
        <StatCard label="Pending requests" value={countByStatus("pending")} icon="P" tone="accent" />
        <StatCard label="Inspections scheduled" value={countByStatus("inspection_scheduled")} icon="S" tone="secondary" />
        <StatCard label="Inspections completed" value={countByStatus("inspection_completed")} icon="C" tone="primary" />
      </div>

      <Card title="Quick actions">
        <div className="cu-quick-actions">
          <Button onClick={() => navigate("/customer/service-requests?tab=new")}>New service request</Button>
          <Button variant="secondary" onClick={() => navigate("/customer/service-requests?tab=active")}>
            My active requests
          </Button>
          <Button variant="secondary" onClick={() => navigate("/customer/service-requests?tab=completed")}>
            Completed requests
          </Button>
          <Button variant="secondary" onClick={() => navigate("/customer/locations")}>Manage my locations</Button>
        </div>
      </Card>

      <Card title="Recent service requests">
        {requests.length === 0 ? (
          <EmptyState message="No service requests yet." />
        ) : (
          <ul className="cu-recent">
            {requests.slice(0, 5).map((request) => (
              <li key={request.id}>
                <span>
                  <strong>{getServiceLabel(request)}</strong>
                  <br />
                  <span className="text-muted">{formatDateTime(request.createdAt)}</span>
                </span>
                <StatusBadge status={request.status} label={getStatusLabel(request.status)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default CustomerDashboard;
