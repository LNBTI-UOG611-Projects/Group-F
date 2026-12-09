// Owner: Sunera (Sub Admin). Lists every service request, with a status filter.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { capitalize, formatDateTime, pestNames, serviceName } from "./format";
import "./subAdmin.css";

// Options for the filter (value "" = all)
const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "inspection_scheduled", label: "Inspection scheduled" },
  { value: "inspection_completed", label: "Inspection completed" },
  { value: "cancelled", label: "Cancelled" },
];

function ServiceRequestsPage() {
  const [status, setStatus] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load the list again every time the filter changes
  useEffect(() => {
    let ignore = false; // stops an old, slow reply from overwriting a newer one

    async function load() {
      setLoading(true);
      setError("");
      try {
        const query = status ? `?status=${status}` : "";
        const data = await api.get(`/api/sub-admin/service-requests${query}`);
        if (!ignore) setRequests(data);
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
  }, [status]);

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
    <Card title="Service Requests" actions={filter}>
      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner text="Loading requests..." />
      ) : requests.length === 0 ? (
        !error && <EmptyState message="No service requests with this status." />
      ) : (
        <div className="table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Service</th>
                <th>Pests</th>
                <th>Priority</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td>{formatDateTime(request.createdAt)}</td>
                  <td>{serviceName(request.serviceCategoryId)}</td>
                  <td>{pestNames(request.pestCategoryIds)}</td>
                  <td className={request.priority === "high" ? "sa-high" : ""}>
                    {capitalize(request.priority)}
                  </td>
                  <td>
                    <StatusBadge status={request.status} />
                  </td>
                  <td>
                    <Link className="sa-link" to={`/sub-admin/service-requests/${request.id}`}>
                      View →
                    </Link>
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

export default ServiceRequestsPage;
