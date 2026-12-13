// Owner: Sasindi (Employee). Leave: request leave, see my requests, cancel a pending one.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import {
  formatDate,
  formatDateTime,
  leaveCategoryName,
  leaveTypeName,
  todayInColombo,
} from "./format";
import "./employee.css";

// What kind of leave (required, no default)
const LEAVE_CATEGORIES = [
  { value: "annual", label: "Annual leave" },
  { value: "sick", label: "Sick leave" },
  { value: "casual", label: "Casual leave" },
  { value: "other", label: "Other" },
];

// How long the leave is
const LEAVE_TYPES = [
  { value: "one_day", label: "One day" },
  { value: "half_day", label: "Half day" },
  { value: "multiple_days", label: "Multiple days" },
];

function LeavePage() {
  // My leave requests
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); // only when the list cannot load
  const [reloadKey, setReloadKey] = useState(0); // +1 = load the list again
  const [cancellingId, setCancellingId] = useState(null);

  // New request form
  const [leaveCategory, setLeaveCategory] = useState(""); // empty = not chosen yet
  const [leaveType, setLeaveType] = useState("one_day");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const isMultiple = leaveType === "multiple_days";

  const confirm = useConfirm(); // the team's confirmation pop-up
  const toast = useToast(); // the team's messages in the corner

  // Load my requests when the page opens and after every change
  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const data = await api.get("/api/employee/leave-requests");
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
  }, [reloadKey]);

  async function handleSubmit(event) {
    event.preventDefault();

    // Check the form in the browser first (the server checks again)
    const errors = {};
    if (!leaveCategory) errors.leaveCategory = "Please choose a leave category";
    if (!startDate) errors.startDate = "Please choose a date.";
    else if (startDate < todayInColombo()) errors.startDate = "Leave cannot start in the past.";
    if (isMultiple && !endDate) errors.endDate = "Please choose an end date.";
    if (isMultiple && startDate && endDate && endDate <= startDate) {
      errors.endDate = "The end date must be after the start date.";
    }
    if (!reason.trim()) errors.reason = "Please give the details.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      // For one day / half day the server sets endDate = startDate
      await api.post("/api/employee/leave-requests", {
        leaveCategory,
        leaveType,
        startDate,
        ...(isMultiple ? { endDate } : {}),
        reason,
      });
      toast.success("Leave request sent. The Main Admin will approve or reject it.");
      setLeaveCategory("");
      setFormErrors({});
      setLeaveType("one_day");
      setStartDate("");
      setEndDate("");
      setReason("");
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(err.message); // e.g. "You already have a pending or approved leave request on these dates"
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(request) {
    const ok = await confirm({
      title: "Cancel this leave request?",
      message: `${leaveCategoryName(request.leaveCategory)} on ${formatDate(request.startDate)} will be cancelled.`,
      confirmLabel: "Cancel request",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!ok) return;

    setCancellingId(request.id);
    try {
      await api.patch(`/api/employee/leave-requests/${request.id}/cancel`);
      toast.success("Leave request cancelled");
      setReloadKey((key) => key + 1);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <>
      <ErrorMessage message={error} />

      <div className="emp-grid">
        {/* New leave request */}
        <Card title="Request leave">
          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="leaveCategory">Leave category</label>
              <select
                id="leaveCategory"
                value={leaveCategory}
                onChange={(e) => setLeaveCategory(e.target.value)}
                aria-invalid={formErrors.leaveCategory ? "true" : undefined}
              >
                <option value="">Choose...</option>
                {LEAVE_CATEGORIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {formErrors.leaveCategory && <p className="field-error">{formErrors.leaveCategory}</p>}
            </div>

            <div className="field">
              <label htmlFor="leaveType">Type</label>
              <select id="leaveType" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
                {LEAVE_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <Input
              id="startDate"
              type="date"
              label={isMultiple ? "From" : "Date"}
              min={todayInColombo()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              error={formErrors.startDate}
            />

            {isMultiple && (
              <Input
                id="endDate"
                type="date"
                label="To"
                min={startDate || todayInColombo()}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                error={formErrors.endDate}
              />
            )}

            <div className="field">
              <label htmlFor="reason">Details</label>
              <textarea
                id="reason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why do you need this leave?"
                aria-invalid={formErrors.reason ? "true" : undefined}
              />
              {formErrors.reason && <p className="field-error">{formErrors.reason}</p>}
            </div>

            <Button type="submit" className="emp-full" disabled={submitting}>
              {submitting ? "Sending..." : "Send leave request"}
            </Button>
          </form>
        </Card>

        {/* My leave requests */}
        <Card title="My leave requests">
          {loading ? (
            <LoadingSpinner text="Loading your leave requests..." />
          ) : requests.length === 0 ? (
            !error && <EmptyState message="No leave requests yet." />
          ) : (
            <ul className="emp-list">
              {requests.map((request) => (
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
                  <p className="text-muted">{request.reason}</p>

                  <div className="emp-item-bottom">
                    <span className="text-muted">Sent {formatDateTime(request.createdAt)}</span>
                    {request.status === "pending" && (
                      <Button
                        variant="secondary"
                        small
                        disabled={cancellingId === request.id}
                        onClick={() => handleCancel(request)}
                      >
                        {cancellingId === request.id ? "Cancelling..." : "Cancel"}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

export default LeavePage;