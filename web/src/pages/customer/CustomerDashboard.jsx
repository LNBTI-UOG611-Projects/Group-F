
import { useState } from "react";
import "./CustomerDashboard.css";
import ServiceLocations from "./ServiceLocations";
import CustomerProfile from "./CustomerProfile";
import ServiceRequests from "./ServiceRequests";
import {
  serviceCategories,
  getNameById,
  getStatusLabel,
} from "./requestOptions";

function CustomerDashboard() {
  const [activePage, setActivePage] = useState("Dashboard");

  // Shared state for Customer pages
  const [locations, setLocations] = useState([]);
  const [requests, setRequests] = useState([]);

  const navigation = [
    "Dashboard",
    "My Profile",
    "Service Locations",
    "Service Requests",
  ];

  const activeLocations = locations.filter(
    (location) => location.status === "active"
  );

  const stats = [
    {
      title: "Service Locations",
      count: activeLocations.length,
      icon: "📍",
    },
    {
      title: "Total Requests",
      count: requests.length,
      icon: "📋",
    },
    {
      title: "Pending Requests",
      count: requests.filter((r) => r.status === "pending").length,
      icon: "⏳",
    },
    {
      title: "Completed Requests",
      count: requests.filter(
        (r) => r.status === "inspection_completed"
      ).length,
      icon: "✅",
    },
  ];

  return (
    <div className="customer-dashboard">
      <aside className="dashboard-sidebar">
        <div className="dashboard-brand">
          <div className="dashboard-logo">PCI</div>
          <div>
            <h2>PCI Colombo</h2>
            <p>Customer Portal</p>
          </div>
        </div>

        <nav className="dashboard-nav">
          {navigation.map((item) => (
            <button
              key={item}
              type="button"
              className={
                activePage === item ? "nav-item active" : "nav-item"
              }
              onClick={() => setActivePage(item)}
            >
              {item === "Dashboard" && "🏠 "}
              {item === "My Profile" && "👤 "}
              {item === "Service Locations" && "📍 "}
              {item === "Service Requests" && "📋 "}
              <span>{item}</span>
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="logout-button"
          onClick={() => alert("Logout will be connected later.")}
        >
          ↪ Logout
        </button>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <h1>{activePage}</h1>
            <p>Welcome to your PCI Colombo customer portal.</p>
          </div>

          <div className="customer-avatar">C</div>
        </header>

        {activePage === "Dashboard" ? (
          <>
            <section className="welcome-section">
              <h2>Welcome Back!</h2>
              <p>
                Manage your pest control services easily
                from your customer dashboard.
              </p>
            </section>

            <section className="dashboard-stats">
              {stats.map((stat) => (
                <div className="stat-card" key={stat.title}>
                  <div className="stat-icon">{stat.icon}</div>
                  <p>{stat.title}</p>
                  <h2>{stat.count}</h2>
                </div>
              ))}
            </section>

            <section className="dashboard-content">
              <div className="content-card">
                <h2>Quick Actions</h2>

                <button
                  type="button"
                  className="action-button"
                  onClick={() =>
                    setActivePage("Service Locations")
                  }
                >
                  + Manage Service Locations
                </button>

                <button
                  type="button"
                  className="action-button secondary"
                  onClick={() =>
                    setActivePage("Service Requests")
                  }
                >
                  View Service Requests
                </button>
              </div>

              <div className="content-card">
                <h2>Recent Service Requests</h2>

                {requests.length === 0 ? (
                  <p className="empty-message">
                    No service requests available yet.
                  </p>
                ) : (
                  requests.slice(0, 3).map((request) => (
                    <p key={request.id}>
                      {getNameById(
                        serviceCategories,
                        request.serviceCategoryId
                      )}{" "}
                      - {getStatusLabel(request.status)}
                    </p>
                  ))
                )}
              </div>
            </section>
          </>
        ) : activePage === "My Profile" ? (
          <CustomerProfile />
        ) : activePage === "Service Locations" ? (
          <ServiceLocations
            locations={locations}
            setLocations={setLocations}
          />
        ) : activePage === "Service Requests" ? (
          <ServiceRequests
            locations={locations}
            requests={requests}
            setRequests={setRequests}
          />
        ) : null}
      </main>
    </div>
  );
}

export default CustomerDashboard;
