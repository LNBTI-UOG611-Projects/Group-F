// Owner: Yasasmi (shared component). The printable service report.
// Every role shows the same report, so every role sees the same words:
//   <ServiceReport report={data} />      data = the reply of GET .../service-reports/:inspectionId
// The "Print or save as PDF" button opens the browser's print window (choose "Save as PDF" there).
// On paper only the report is printed (see ServiceReport.css).
import Button from "./Button";
import "./ServiceReport.css";

const TIME_ZONE = "Asia/Colombo";

// "2026-12-21T20:00:00.000Z" -> "22 Dec 2026" (Sri Lanka time)
function formatDate(iso) {
  return iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE })
    : "-";
}

// -> "22 Dec 2026, 1:30 am"
function formatDateTime(iso) {
  return iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: TIME_ZONE,
      })
    : "-";
}

const LEVEL_LABEL = { low: "Low", medium: "Medium", high: "High" };

// A label with its value, e.g. "Customer / Nimal Perera". Hidden when there is no value.
function Fact({ label, children }) {
  if (!children) return null;
  return (
    <div className="sr-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ServiceReport({ report }) {
  const { company, customer, location, service, inspection, treatment } = report;
  const contact = [company.hotline && `Hotline ${company.hotline}`, company.email, company.address].filter(Boolean);

  return (
    <article className="service-report" aria-label={`Service report ${report.reportNumber}`}>
      <div className="sr-toolbar no-print">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
      </div>

      <div className="sr-head">
        <div>
          <p className="sr-company">{company.name}</p>
          {contact.length > 0 && <p className="sr-contact">{contact.join("  |  ")}</p>}
        </div>
        <div className="sr-title">
          <h1>Service report</h1>
          <p className="sr-number">{report.reportNumber}</p>
          <p className="sr-contact">Issued {formatDate(report.issuedAt)}</p>
        </div>
      </div>

      <section className="sr-section" aria-label="Job details">
        <dl className="sr-facts">
          <Fact label="Customer">{customer.name}</Fact>
          <Fact label="Customer phone">{customer.contactNumber}</Fact>
          <Fact label="Place treated">{location.name}</Fact>
          <Fact label="Address">{location.address}</Fact>
          <Fact label="Contact at the place">{location.contactPerson}</Fact>
          <Fact label="Service">{service.name}</Fact>
          <Fact label="Pests">{report.pests.length > 0 ? report.pests.join(", ") : null}</Fact>
          <Fact label="Treated by">
            {treatment.technician.name}
            {treatment.technician.code ? ` (${treatment.technician.code})` : ""}
          </Fact>
          <Fact label="Inspection">{formatDateTime(inspection.completedAt || inspection.scheduledAt)}</Fact>
          <Fact label="Treatment finished">{formatDateTime(treatment.completedAt)}</Fact>
        </dl>
      </section>

      <section className="sr-section">
        <h2>What we found</h2>
        <p className="sr-text">{inspection.findings || "No findings were recorded."}</p>
        {inspection.severity && (
          <p className="sr-note">Level of infestation: <strong>{LEVEL_LABEL[inspection.severity] || inspection.severity}</strong></p>
        )}
      </section>

      <section className="sr-section">
        <h2>What was used</h2>
        {treatment.chemicals.map((chemical) => (
          <div key={chemical.name} className="sr-chemical">
            <h3>
              {chemical.name}
              {chemical.hazardLevel && <span className="sr-chip">Hazard: {LEVEL_LABEL[chemical.hazardLevel] || chemical.hazardLevel}</span>}
            </h3>
            <dl className="sr-facts sr-facts-wide">
              <Fact label="Active ingredient">{chemical.activeIngredient}</Fact>
              <Fact label="Possible side effects">{chemical.sideEffects}</Fact>
              <Fact label="Precautions">{chemical.precautions}</Fact>
              <Fact label="First aid">{chemical.firstAid}</Fact>
            </dl>
          </div>
        ))}
      </section>

      <section className="sr-section sr-callout">
        <h2>After the treatment</h2>
        {treatment.reEntryHours != null && (
          <p className="sr-stay"><strong>Stay out for at least {treatment.reEntryHours} {treatment.reEntryHours === 1 ? "hour" : "hours"}.</strong></p>
        )}
        {treatment.precautionSummary && <p className="sr-text">{treatment.precautionSummary}</p>}
        {treatment.warnings.length > 0 && (
          <ul className="sr-list">
            {treatment.warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        )}
      </section>

      <section className="sr-section">
        <h2>Safety checks done by our technician</h2>
        {treatment.safetyChecks.length > 0 ? (
          <ul className="sr-list sr-ticks">
            {treatment.safetyChecks.map((check) => <li key={check}>{check}</li>)}
          </ul>
        ) : (
          <p className="sr-text">No safety checks were recorded.</p>
        )}
        <p className="sr-note">
          The customer agreed to this treatment plan (version {treatment.planVersion}) on {formatDateTime(treatment.acceptedAt)}.
        </p>
      </section>

      <footer className="sr-foot">
        Issued by {company.name} from the job record. The safety information above is copied from the product label or safety data sheet entered by {company.name}.
        {company.hotline ? ` Questions? Call ${company.hotline}.` : ""}
      </footer>
    </article>
  );
}

export default ServiceReport;
