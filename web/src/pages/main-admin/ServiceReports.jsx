// Owner: Yasasmi (Main Admin). Service Reports: the list of finished jobs and one printable report.
// Calls the admin API (server/src/routes/adminServiceReports.routes.js):
//   GET /api/admin/service-reports                  finished jobs, newest first
//   GET /api/admin/service-reports/:inspectionId    one full report
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import ServiceReport from "../../components/common/ServiceReport";
import "./ServiceReports.css";

const BASE = "/api/admin/service-reports";

// "2026-12-21T20:00:00.000Z" -> "22 Dec 2026" (Sri Lanka time)
function formatDate(iso) {
  return iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" })
    : "-";
}

export function ServiceReports() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(BASE)
      .then(setRows)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  // Search by report number, customer, place, service or technician
  const text = search.trim().toLowerCase();
  const shown = text
    ? rows.filter((row) =>
        [row.reportNumber, row.customerName, row.locationName, row.serviceName, row.employeeName]
          .join(" ")
          .toLowerCase()
          .includes(text)
      )
    : rows;

  if (loading) return <LoadingSpinner />;

  return (
    <div className="sv-page">
      <p className="sv-intro">
        A report is ready for every job where the customer agreed to the treatment plan and the technician finished the treatment.
        Open one to print it or save it as a PDF.
      </p>
      <ErrorMessage message={error} />

      <Card>
        <label className="sv-search">
          <span>Search reports</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Report number, customer, place, service or technician"
          />
        </label>

        {shown.length === 0 ? (
          <EmptyState
            message={
              rows.length === 0
                ? "No reports yet. A report appears here after a technician finishes an accepted treatment."
                : "No report matches your search. Try another word, or clear the search box."
            }
          />
        ) : (
          <div className="sv-table-wrap">
            <table className="sv-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Finished</th>
                  <th>Customer</th>
                  <th>Place</th>
                  <th>Service</th>
                  <th>Technician</th>
                  <th><span className="sv-hidden">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.inspectionId}>
                    <td><strong>{row.reportNumber}</strong></td>
                    <td>{formatDate(row.completedAt)}</td>
                    <td>{row.customerName}</td>
                    <td>{row.locationName}</td>
                    <td>{row.serviceName}</td>
                    <td>{row.employeeName}</td>
                    <td>
                      <Link className="sv-open" to={`/main-admin/service-reports/${row.inspectionId}`}>
                        View report
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function ServiceReportView() {
  const { inspectionId } = useParams();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`${BASE}/${encodeURIComponent(inspectionId)}`)
      .then(setReport)
      .catch((err) => setError(err.message));
  }, [inspectionId]);

  return (
    <div className="sv-page">
      <p className="sv-back no-print">
        <Link to="/main-admin/service-reports">Back to all reports</Link>
      </p>
      <ErrorMessage message={error} />
      {!report && !error && <LoadingSpinner />}
      {report && <ServiceReport report={report} />}
    </div>
  );
}
