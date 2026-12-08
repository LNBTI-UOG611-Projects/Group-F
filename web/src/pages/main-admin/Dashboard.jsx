// Owner: Yasasmi (Main Admin). Dashboard: the Main Admin's home page.
// Calls GET /api/admin/dashboard (INTERIM_PLAN §4), which returns:
//   { totalRequests, requestsByStatus, pendingLeaveRequests, activeCustomers,
//     activeEmployees, lowStockCount, lowStockItems }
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
            <StatCard label="Service requests" value={data.totalRequests} icon="SR" />
            <StatCard label="Pending requests" value={data.requestsByStatus.pending} icon="P" tone="accent" />
            <StatCard label="Pending leave" value={data.pendingLeaveRequests} icon="L" tone="secondary" />
            <StatCard label="Low stock items" value={data.lowStockCount} icon="S" tone="accent" />
            <StatCard label="Active customers" value={data.activeCustomers} icon="C" />
            <StatCard label="Active employees" value={data.activeEmployees} icon="E" tone="secondary" />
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
          </div>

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
