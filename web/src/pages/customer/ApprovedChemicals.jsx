// Owner: Dulni (Customer). Approved Chemicals page (supervisor request).
// Shows the chemicals PCI Colombo is approved to use, with the documents from the
// relevant authorities (registration number, who issued it, valid until).
// Calls GET /api/categories/chemicals (Yasasmi's API). It only returns documents that the
// Main Admin has verified, that have not expired, and that are marked "Customers may see".
//   [{ id, name, pests: ["Cockroaches"],
//      documents: [{ id, documentType, title, issuer, referenceNumber, expiresAt }] }]
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import "./ApprovedChemicals.css";

// Document type codes -> words shown to the customer
const TYPE_LABELS = {
  chemical_registration: "Registration",
  certificate: "Certificate",
  safety_data_sheet: "Safety data sheet",
  company_license: "Licence",
  other: "Document",
};

// "2027-06-30" -> "30 Jun 2027"
function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function ApprovedChemicals() {
  const [chemicals, setChemicals] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // READ: load the list once when the page opens
  useEffect(() => {
    api.get("/api/categories/chemicals")
      .then(setChemicals)
      .catch((err) =>
        // "Route not found" means the server doesn't have this list yet (Main Admin part not merged)
        setError(err.message.includes("Route not found") ? "The approved chemicals list isn't available yet." : err.message)
      )
      .finally(() => setLoading(false));
  }, []);

  // Search by chemical name or pest name
  const text = search.trim().toLowerCase();
  const shown = chemicals.filter(
    (c) => !text || c.name.toLowerCase().includes(text) || c.pests.some((p) => p.toLowerCase().includes(text))
  );

  return (
    <Card title="Approved Chemicals">
      <p className="text-muted chem-intro">
        These are the chemicals PCI Colombo is approved to use at your premises, with the registration
        details from the relevant authorities. Only verified documents that have not expired are shown.
      </p>

      {chemicals.length > 0 && (
        <div className="field chem-search">
          <label htmlFor="chem-search">Search by chemical or pest</label>
          <input id="chem-search" type="search" value={search} placeholder="e.g. Termites"
            onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : error ? null : chemicals.length === 0 ? (
        <EmptyState message="No approved chemicals are listed yet." />
      ) : shown.length === 0 ? (
        <EmptyState message={`No chemicals match "${search.trim()}".`} />
      ) : (
        <ul className="chem-list">
          {shown.map((chemical) => (
            <li key={chemical.id} className="chem-item">
              <div className="chem-head">
                <h3 className="chem-name">{chemical.name}</h3>
                <StatusBadge status="approved" label="Approved" />
              </div>
              {chemical.pests.length > 0 && (
                <p className="chem-pests">Used for: {chemical.pests.join(", ")}</p>
              )}

              {chemical.documents.length === 0 ? (
                <p className="text-muted chem-none">
                  Authority details are being updated. Please contact us if you need them.
                </p>
              ) : (
                <table className="chem-docs">
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Authority</th>
                      <th>Reference no.</th>
                      <th>Valid until</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chemical.documents.map((doc) => (
                      <tr key={doc.id}>
                        <td data-label="Document">{TYPE_LABELS[doc.documentType] || "Document"}</td>
                        <td data-label="Authority">{doc.issuer || "-"}</td>
                        <td data-label="Reference no.">{doc.referenceNumber || "-"}</td>
                        <td data-label="Valid until">{doc.expiresAt ? formatDate(doc.expiresAt) : "No expiry"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default ApprovedChemicals;
