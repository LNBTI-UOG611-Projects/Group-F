// Owner: Sunera (Sub Admin). Jobs that can be invoiced, and every invoice.
// Calls:
//   GET  /api/sub-admin/invoices/billable        accepted quotations with no invoice yet
//   GET  /api/sub-admin/invoices (?status=)      the list
//   POST /api/sub-admin/invoices/:inspectionId   create the invoice
// Nobody types a price here: the server copies the amounts from the accepted quotation.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { InvoiceBadge } from "../../components/common/Invoice";
import { formatDay, formatMoney } from "../../components/common/invoiceFormat";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./subAdmin.css";

const BASE = "/api/sub-admin/invoices";

const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partially_paid", label: "Partly paid" },
  { value: "overdue", label: "Overdue" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Voided" },
];

function InvoicesPage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();

  const [status, setStatus] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [jobs, setJobs] = useState([]); // ready to invoice
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creatingId, setCreatingId] = useState(""); // the job being invoiced now

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const query = status ? `?status=${status}` : "";
        const [invoiceData, jobData] = await Promise.all([
          api.get(`${BASE}${query}`),
          api.get(`${BASE}/billable`),
        ]);
        if (!ignore) {
          setInvoices(invoiceData);
          setJobs(jobData);
        }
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

  async function handleCreate(job) {
    const ok = await confirm({
      title: "Create this invoice?",
      message: `${job.customerName}, ${job.serviceName}: ${formatMoney(job.total)}. The amounts come from the accepted quotation. Payment is due in 14 days.`,
      confirmLabel: "Create invoice",
    });
    if (!ok) return;

    setCreatingId(job.inspectionId);
    setError("");
    try {
      await api.post(`${BASE}/${job.inspectionId}`, {});
      toast.success("Invoice created");
      navigate(`/sub-admin/invoices/${job.inspectionId}`); // open the new invoice
    } catch (err) {
      setError(err.message);
      setCreatingId("");
    }
  }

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
    <div className="sa-stack">
      <ErrorMessage message={error} />

      <Card title="Ready to invoice">
        {loading ? (
          <LoadingSpinner text="Loading jobs..." />
        ) : jobs.length === 0 ? (
          !error && (
            <EmptyState message="Nothing to invoice. A job appears here after the customer accepts its quotation." />
          )
        ) : (
          <div className="table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Location</th>
                  <th className="sa-num">Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.inspectionId}>
                    <td>{job.customerName}</td>
                    <td>{job.serviceName}</td>
                    <td>{job.locationName}</td>
                    <td className="sa-num">{formatMoney(job.total)}</td>
                    <td className="sa-num">
                      <Button small disabled={creatingId !== ""} onClick={() => handleCreate(job)}>
                        {creatingId === job.inspectionId ? "Creating..." : "Create invoice"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Invoices" actions={filter}>
        {loading ? (
          <LoadingSpinner text="Loading invoices..." />
        ) : invoices.length === 0 ? (
          !error && <EmptyState message={status ? "No invoices with this status." : "No invoices yet."} />
        ) : (
          <div className="table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Customer</th>
                  <th>Service</th>
                  <th>Due</th>
                  <th className="sa-num">Total</th>
                  <th className="sa-num">Balance</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.inspectionId}>
                    <td>{invoice.invoiceNumber}</td>
                    <td>{invoice.customerName}</td>
                    <td>{invoice.serviceName}</td>
                    <td className={invoice.overdue ? "sa-high" : ""}>{formatDay(invoice.dueDate)}</td>
                    <td className="sa-num">{formatMoney(invoice.total)}</td>
                    <td className="sa-num">{formatMoney(invoice.balance)}</td>
                    <td>
                      <InvoiceBadge invoice={invoice} />
                    </td>
                    <td>
                      <Link className="sa-link" to={`/sub-admin/invoices/${invoice.inspectionId}`}>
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
    </div>
  );
}

export default InvoicesPage;
