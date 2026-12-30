// Owner: Sunera (Sub Admin). Every quotation, newest change first, with a status filter.
// Call: GET /api/sub-admin/quotations (optional ?status=sent|accepted|declined)
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { QUOTATION_STATUS, formatDateTime, formatDay, formatMoney, serviceName } from "./format";
import "./subAdmin.css";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "sent", label: "Waiting for customer" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
];

function QuotationsPage() {
  const [status, setStatus] = useState("");
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const query = status ? `?status=${status}` : "";
        const data = await api.get(`/api/sub-admin/quotations${query}`);
        if (!ignore) setQuotations(data);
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
    <Card title="Quotations" actions={filter}>
      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner text="Loading quotations..." />
      ) : quotations.length === 0 ? (
        !error && (
          <EmptyState message="No quotations yet. Open a request with a completed inspection to make one." />
        )
      ) : (
        <div className="table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Last sent</th>
                <th>Customer</th>
                <th>Service</th>
                <th className="sa-num">Total</th>
                <th>Valid until</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {quotations.map((q) => {
                const [tone, label] = QUOTATION_STATUS[q.status] || ["pending", q.status];
                return (
                  <tr key={q.id}>
                    <td>{formatDateTime(q.updatedAt)}</td>
                    <td>{q.customerName || "-"}</td>
                    <td>{serviceName(q.serviceCategoryId)}</td>
                    <td className="sa-num">{formatMoney(q.total)}</td>
                    <td className={q.expired ? "sa-high" : ""}>
                      {formatDay(q.validUntil)}
                      {q.expired ? " (expired)" : ""}
                    </td>
                    <td>
                      <StatusBadge status={tone} label={`${label} · v${q.version}`} />
                    </td>
                    <td>
                      <Link className="sa-link" to={`/sub-admin/service-requests/${q.requestId}`}>
                        View →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default QuotationsPage;
