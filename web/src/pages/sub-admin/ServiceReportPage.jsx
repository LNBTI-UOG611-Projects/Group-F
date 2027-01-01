// Owner: Sunera (Sub Admin). One printable service report.
// Call: GET /api/sub-admin/service-reports/:inspectionId
// The report itself is the shared <ServiceReport> component, so every role sees the same one.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../services/api";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import ServiceReport from "../../components/common/ServiceReport";
import "./subAdmin.css";

function ServiceReportPage() {
  const { inspectionId } = useParams();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await api.get(`/api/sub-admin/service-reports/${inspectionId}`);
        if (!ignore) setReport(data);
      } catch (err) {
        if (!ignore) setError(err.message);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [inspectionId]);

  return (
    <div className="sa-stack">
      {/* "no-print" keeps this link off the printed report */}
      <Link className="sa-link sa-back no-print" to="/sub-admin/service-reports">
        ← Back to service reports
      </Link>
      <ErrorMessage message={error} />
      {!report && !error && <LoadingSpinner text="Loading service report..." />}
      {report && <ServiceReport report={report} />}
    </div>
  );
}

export default ServiceReportPage;
