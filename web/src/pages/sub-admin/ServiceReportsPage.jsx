// Owner: Sunera (Sub Admin). Every finished treatment, newest first, with a search box.
// Call: GET /api/sub-admin/service-reports
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { formatDateTime } from "./format";
import "./subAdmin.css";

function ServiceReportsPage() {
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await api.get("/api/sub-admin/service-reports");
        if (!ignore) setReports(data);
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

  // Keep only the rows that contain the search text (capital letters don't matter)
  const text = search.trim().toLowerCase();
  const shown = reports.filter((report) =>
    [report.reportNumber, report.customerName, report.locationName, report.serviceName, report.employeeName]
      .join(" ")
      .toLowerCase()
      .includes(text)
  );

  const searchBox = (
    <label className="sa-filter">
      Search
      <input
        type="search"
        placeholder="Customer, location, number..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </label>
  );

  return (
    <Card title="Service Reports" actions={searchBox}>
      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner text="Loading service reports..." />
      ) : shown.length === 0 ? (
        !error && (
          <EmptyState
            message={
              reports.length === 0
                ? "No reports yet. A report appears here after the employee finishes a treatment."
                : "No report matches your search."
            }
          />
        )
      ) : (
        <div className="table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Report</th>
                <th>Finished</th>
                <th>Customer</th>
                <th>Location</th>
                <th>Service</th>
                <th>Employee</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((report) => (
                <tr key={report.inspectionId}>
                  <td>{report.reportNumber}</td>
                  <td>{formatDateTime(report.completedAt)}</td>
                  <td>{report.customerName}</td>
                  <td>{report.locationName}</td>
                  <td>{report.serviceName}</td>
                  <td>{report.employeeName}</td>
                  <td>
                    <Link className="sa-link" to={`/sub-admin/service-reports/${report.inspectionId}`}>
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

export default ServiceReportsPage;
