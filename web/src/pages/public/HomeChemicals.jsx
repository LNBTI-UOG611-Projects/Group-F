// Owner: Yasasmi. "Approved chemicals" section of the public home page (supervisor request).
// Visitors see the chemicals PCI is approved to use and the relevant authorities, without logging in.
// GET /api/categories/approved-chemicals (public): only approved, active chemicals, and only
// authority documents that are verified, not expired and marked "Customers may see".
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import "./HomeChemicals.css";

const TYPE_LABELS = {
  chemical_registration: "Registration",
  certificate: "Certificate",
  safety_data_sheet: "Safety data sheet",
  company_license: "Licence",
  other: "Document",
};
const HAZARD_LABELS = { low: "Low hazard", medium: "Medium hazard", high: "High hazard" };

// "2027-06-30" -> "30 Jun 2027"
function formatDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function HomeChemicals() {
  const [chemicals, setChemicals] = useState([]);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"

  useEffect(() => {
    api.get("/api/categories/approved-chemicals")
      .then((data) => { setChemicals(data); setStatus("ready"); })
      .catch(() => setStatus("error"));
  }, []);

  return (
    <section className="home-chemicals" id="chemicals" aria-labelledby="chemicals-title">
      <div className="home-wrap">
        <h2 id="chemicals-title">Approved chemicals</h2>
        <p className="home-chemicals-intro">
          The chemicals we are approved to use, with their registration from the relevant authorities.
          Only checked documents that have not expired are shown.
        </p>

        {status === "loading" && <p className="home-chemicals-note">Loading the list...</p>}
        {status === "error" && (
          <p className="home-chemicals-note">The list can't be loaded right now. Call us and we'll tell you what we use.</p>
        )}
        {status === "ready" && chemicals.length === 0 && (
          <p className="home-chemicals-note">Our approved chemicals list will appear here soon.</p>
        )}

        {status === "ready" && chemicals.length > 0 && (
          <ul className="home-chem-list">
            {chemicals.map((chemical) => (
              <li key={chemical.id} className="home-chem">
                <div className="home-chem-head">
                  <h3>{chemical.name}</h3>
                  {chemical.safety && (
                    <span className={`home-hazard home-hazard-${chemical.safety.hazardLevel}`}>
                      {HAZARD_LABELS[chemical.safety.hazardLevel]}
                    </span>
                  )}
                </div>
                {chemical.pests.length > 0 && <p className="home-chem-pests">Used for {chemical.pests.join(", ").toLowerCase()}</p>}

                {chemical.documents.length === 0 ? (
                  <p className="home-chem-none">Authority details are being updated.</p>
                ) : (
                  <table className="home-chem-docs">
                    <thead>
                      <tr><th>Document</th><th>Authority</th><th>Reference no.</th><th>Valid until</th></tr>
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

                {chemical.safety && (
                  <details className="home-chem-safety">
                    <summary>Safety information</summary>
                    <dl>
                      <dt>Possible side effects</dt><dd>{chemical.safety.sideEffects}</dd>
                      <dt>Precautions</dt><dd>{chemical.safety.precautions}</dd>
                      <dt>First aid</dt><dd>{chemical.safety.firstAid}</dd>
                      <dt>Stay out after treatment</dt><dd>{chemical.safety.reEntryHours} hours</dd>
                    </dl>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default HomeChemicals;
