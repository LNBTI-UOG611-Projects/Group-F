// Owner: Yasasmi (Main Admin). Dashboard: the Main Admin's home page.
// Calls GET /api/admin/dashboard (INTERIM_PLAN §4), which returns:
//   { totalRequests, requestsByStatus, pendingLeaveRequests, activeCustomers,
//     activeEmployees, lowStockCount, lowStockItems,
//     documents: { total, expired, expiringSoon, needsReview, attention: [...] }, pendingReviews,
//     recentActivity: [{ id, type, text, at, link }] }
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import "./Dashboard.css";

// Order in which request statuses are listed (the flow in INTERIM_PLAN §2)
const REQUEST_STATUSES = ["pending", "inspection_scheduled", "inspection_completed", "cancelled"];

// What to write under a document's name on the "Documents needing attention" card
function documentProblem(doc) {
  if (doc.expiryState === "expired") {
    return { tone: "rejected", label: `Expired ${-doc.daysToExpiry} day${doc.daysToExpiry === -1 ? "" : "s"} ago` };
  }
  if (doc.expiryState === "expiring_soon") {
    return { tone: "pending", label: doc.daysToExpiry === 0 ? "Expires today" : `Expires in ${doc.daysToExpiry} day${doc.daysToExpiry === 1 ? "" : "s"}` };
  }
  return { tone: "pending", label: "Needs review" };
}

// Label and badge colour for each kind of activity
const ACTIVITY_TYPES = {
  request: { label: "Request", tone: "pending" },
  customer: { label: "New customer", tone: "active" },
  leave: { label: "Leave", tone: "pending" },
  review: { label: "Review", tone: "active" },
};

// "just now", "5 minutes ago", "2 hours ago", "yesterday", or the date
function timeAgo(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// "Good morning" / "Good afternoon" / "Good evening" from the current hour
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning,";
  if (hour < 17) return "Good afternoon,";
  return "Good evening,";
}

function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  // READ: load the counts once when the page opens
  useEffect(() => {
    api.get("/api/admin/dashboard")
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="dashboard">
      <section className="dashboard-welcome">
        <p className="dashboard-greeting">{greeting()}</p>
        <h2 className="dashboard-name">Main Admin</h2>
        <p className="text-muted">Here is what is happening at PCI Colombo today.</p>
      </section>

      <ErrorMessage message={error} />

      {!data && !error && <LoadingSpinner />}

      {data && (
        <>
          <div className="grid-cards">
            <StatCard label="Service requests" value={data.totalRequests} icon="SR" to="/main-admin/reports" />
            <StatCard label="Pending requests" value={data.requestsByStatus.pending} icon="P" tone="accent" to="/main-admin/reports" />
            <StatCard label="Pending leave" value={data.pendingLeaveRequests} icon="L" tone="secondary" to="/main-admin/leave-requests" />
            <StatCard label="Low stock items" value={data.lowStockCount} icon="S" tone="accent" to="/main-admin/inventory?show=low" />
            <StatCard label="Active customers" value={data.activeCustomers} icon="C" to="/main-admin/users?role=customer" />
            <StatCard label="Active employees" value={data.activeEmployees} icon="E" tone="secondary" to="/main-admin/users?role=employee" />
          </div>

          <div className="dashboard-panels">
            <Card title="Requests by status">
              <ul className="dashboard-status-list">
                {REQUEST_STATUSES.map((status) => (
                  <li key={status}>
                    <StatusBadge status={status} />
                    <span className="dashboard-count">{data.requestsByStatus[status] ?? 0}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card
              title="Low stock"
              actions={<Link to="/main-admin/inventory" className="dashboard-link">View inventory →</Link>}
            >
              {data.lowStockItems.length === 0 ? (
                <p className="text-muted">All items are above their reorder level.</p>
              ) : (
                <ul className="dashboard-stock-list">
                  {data.lowStockItems.map((item) => (
                    <li key={item.id}>
                      <span className="dashboard-item-name">{item.name}</span>
                      <span className="text-muted">
                        {item.quantityOnHand} / {item.reorderLevel} {item.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="Documents needing attention"
              actions={<Link to="/main-admin/safety-documents" className="dashboard-link">View documents →</Link>}
            >
              {data.documents.total === 0 ? (
                <p className="text-muted">No safety documents yet – add your company licence first.</p>
              ) : data.documents.attention.length === 0 ? (
                <p className="text-muted">All documents are verified and up to date.</p>
              ) : (
                <>
                  <ul className="dashboard-doc-counts">
                    <li className={data.documents.expired ? "is-danger" : ""}>
                      <span className="dashboard-count">{data.documents.expired}</span> expired
                    </li>
                    <li className={data.documents.expiringSoon ? "is-warning" : ""}>
                      <span className="dashboard-count">{data.documents.expiringSoon}</span> expiring in 30 days
                    </li>
                    <li className={data.documents.needsReview ? "is-warning" : ""}>
                      <span className="dashboard-count">{data.documents.needsReview}</span> need review
                    </li>
                  </ul>
                  <ul className="dashboard-stock-list">
                    {data.documents.attention.map((doc) => {
                      const problem = documentProblem(doc);
                      return (
                        <li key={doc.id}>
                          <span className="dashboard-item-name">{doc.title}</span>
                          <StatusBadge status={problem.tone} label={problem.label} />
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Card>
          </div>

          <Card title="Recent activity">
            {data.recentActivity.length === 0 ? (
              <p className="text-muted">
                Nothing yet. New customers, service requests, leave requests and reviews will show up here.
              </p>
            ) : (
              <ul className="dashboard-activity">
                {data.recentActivity.map((item) => {
                  const kind = ACTIVITY_TYPES[item.type] || ACTIVITY_TYPES.request;
                  return (
                    <li key={item.id}>
                      <StatusBadge status={kind.tone} label={kind.label} />
                      <span className="dashboard-activity-text">
                        {item.link ? (
                          <Link to={item.link} className="dashboard-link">{item.text}</Link>
                        ) : (
                          item.text
                        )}
                      </span>
                      <span className="text-muted dashboard-activity-time" title={new Date(item.at).toLocaleString("en-GB")}>
                        {timeAgo(item.at)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {data.pendingReviews > 0 && (
            <p className="dashboard-note">
              {data.pendingReviews} customer review{data.pendingReviews > 1 ? "s are" : " is"} waiting for you to
              publish or hide. <Link to="/main-admin/reviews" className="dashboard-link">Review →</Link>
            </p>
          )}

          {data.pendingLeaveRequests > 0 && (
            <p className="dashboard-note">
              {data.pendingLeaveRequests} leave request{data.pendingLeaveRequests > 1 ? "s are" : " is"} waiting
              for your approval. <Link to="/main-admin/leave-requests" className="dashboard-link">Review →</Link>
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default Dashboard;
