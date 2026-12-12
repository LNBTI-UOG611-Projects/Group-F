// Owner: Yasasmi (Main Admin). Leave Approvals page.
// Calls the admin API (INTERIM_PLAN §4):
//   GET   /api/admin/leave-requests?status=pending   list (status is optional)
//   PATCH /api/admin/leave-requests/:id              { status: "approved" | "rejected" }
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./LeaveRequests.css";

// Filter buttons: "" means all statuses
const FILTERS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

// Duration of the leave (leaveType)
const LEAVE_TYPES = {
  one_day: "One day",
  half_day: "Half day",
  multiple_days: "Multiple days",
};

// Kind of leave (leaveCategory). Older requests have none: "Not specified".
const LEAVE_CATEGORIES = {
  annual: "Annual leave",
  sick: "Sick leave",
  casual: "Casual leave",
  other: "Other",
};

// "2026-12-21" -> "21 Dec 2026" (dates are stored as plain YYYY-MM-DD text)
function formatDate(value) {
  if (!value) return "-";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function LeaveRequests() {
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner
  const [filter, setFilter] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null); // the request being approved/rejected

  // READ: load the list whenever the filter changes
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const query = filter ? `?status=${filter}` : "";
        const data = await api.get(`/api/admin/leave-requests${query}`);
        if (!cancelled) setRequests(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [filter]);

  // UPDATE: approve or reject a pending request
  async function review(request, status) {
    const approving = status === "approved";
    const ok = await confirm({
      title: approving ? "Approve this leave request?" : "Reject this leave request?",
      message: `${request.employeeName} · ${formatDate(request.startDate)}${
        request.endDate !== request.startDate ? ` - ${formatDate(request.endDate)}` : ""
      }. This can't be changed afterwards.`,
      confirmLabel: approving ? "Approve" : "Reject",
      tone: approving ? "primary" : "danger",
    });
    if (!ok) return;

    setBusyId(request.id);
    setError("");
    try {
      const updated = await api.patch(`/api/admin/leave-requests/${request.id}`, { status });
      setRequests((list) =>
        filter === "pending"
          ? list.filter((r) => r.id !== request.id)                       // it's no longer pending
          : list.map((r) => (r.id === request.id ? { ...r, ...updated } : r))
      );
      toast.success(`Leave request from ${request.employeeName} ${approving ? "approved" : "rejected"}`);
    } catch (err) {
      setError(err.message); // e.g. "Only pending leave requests can be approved or rejected"
    } finally {
      setBusyId(null);
    }
  }

  const emptyText = filter
    ? `No ${FILTERS.find((f) => f.value === filter).label.toLowerCase()} leave requests.`
    : "No leave requests yet.";

  return (
    <Card title="Leave requests">
      <div className="leave-filters" role="tablist">
        {FILTERS.map((f) => (
          <Button
            key={f.label}
            small
            variant={f.value === filter ? "primary" : "secondary"}
            role="tab"
            aria-selected={f.value === filter}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : requests.length === 0 && !error ? (
        <EmptyState message={emptyText} />
      ) : (
        <div className="table-wrap">
          <table className="leave-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Category</th>
                <th>Type</th>
                <th>Dates</th>
                <th>Reason</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td className="leave-employee">{request.employeeName}</td>
                  <td>
                    {LEAVE_CATEGORIES[request.leaveCategory] || (
                      <span className="text-muted">Not specified</span>
                    )}
                  </td>
                  <td>{LEAVE_TYPES[request.leaveType] || request.leaveType}</td>
                  <td className="leave-dates">
                    {request.startDate === request.endDate
                      ? formatDate(request.startDate)
                      : `${formatDate(request.startDate)} - ${formatDate(request.endDate)}`}
                  </td>
                  <td>{request.reason || "-"}</td>
                  <td><StatusBadge status={request.status} /></td>
                  <td>
                    {request.status === "pending" ? (
                      <div className="leave-actions">
                        <Button small disabled={busyId === request.id} onClick={() => review(request, "approved")}>
                          Approve
                        </Button>
                        <Button small variant="secondary" disabled={busyId === request.id} onClick={() => review(request, "rejected")}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span className="text-muted">Reviewed</span>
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

export default LeaveRequests;
