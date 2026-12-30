// Owner: Yasasmi (shared component). The printable invoice.
// Every role shows the same invoice:
//   <Invoice invoice={data} />    data = the reply of GET .../invoices/:inspectionId
// Pass children (for example the "record a payment" form) to show them under the invoice on screen only.
// The "Print or save as PDF" button opens the browser's print window (choose "Save as PDF" there).
import Button from "./Button";
import StatusBadge from "./StatusBadge";
import { METHOD_LABEL, formatDay, formatMoney, shownStatus } from "./invoiceFormat";
import "./Invoice.css";

const STATUS_LABEL = { partially_paid: "Partly paid", overdue: "Overdue", void: "Voided" };

export function InvoiceBadge({ invoice }) {
  const status = shownStatus(invoice);
  return <StatusBadge status={status} label={STATUS_LABEL[status]} />;
}

function Invoice({ invoice, children }) {
  const { company, customer, location, service } = invoice;
  const contact = [company.hotline && `Hotline ${company.hotline}`, company.email, company.address].filter(Boolean);
  const money = (value) => formatMoney(value, invoice.currency);

  return (
    <article className="invoice" aria-label={`Invoice ${invoice.invoiceNumber}`}>
      <div className="inv-toolbar no-print">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
      </div>

      {invoice.status === "void" && (
        <p className="inv-void" role="status">
          This invoice was voided{invoice.voidReason ? `: ${invoice.voidReason}` : "."}
        </p>
      )}

      <div className="inv-head">
        <div>
          <p className="inv-company">{company.name}</p>
          {contact.length > 0 && <p className="inv-muted">{contact.join("  |  ")}</p>}
        </div>
        <div className="inv-title">
          <h1>Invoice</h1>
          <p className="inv-number">{invoice.invoiceNumber}</p>
          <p className="inv-muted">Issued {formatDay(invoice.issueDate)}</p>
          <p className="inv-muted">Due {formatDay(invoice.dueDate)}</p>
          <p className="inv-status"><InvoiceBadge invoice={invoice} /></p>
        </div>
      </div>

      <dl className="inv-facts">
        <div><dt>Bill to</dt><dd>{customer.name}{customer.contactNumber ? `\n${customer.contactNumber}` : ""}</dd></div>
        <div><dt>Service place</dt><dd>{location.name}{location.address ? `\n${location.address}` : ""}</dd></div>
        <div><dt>Service</dt><dd>{service.name}</dd></div>
      </dl>

      <div className="inv-table-wrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th>Description</th>
              <th className="inv-num">Quantity</th>
              <th className="inv-num">Unit price</th>
              <th className="inv-num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, index) => (
              <tr key={index}>
                <td>{line.description}</td>
                <td className="inv-num">{line.quantity}{line.unit ? ` ${line.unit}` : ""}</td>
                <td className="inv-num">{money(line.unitPrice)}</td>
                <td className="inv-num">{money(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="inv-totals">
        <div><dt>Subtotal</dt><dd>{money(invoice.subtotal)}</dd></div>
        {invoice.discount > 0 && <div><dt>Discount</dt><dd>- {money(invoice.discount)}</dd></div>}
        {invoice.taxRate > 0 && <div><dt>Tax ({invoice.taxRate}%)</dt><dd>{money(invoice.taxAmount)}</dd></div>}
        <div className="inv-total"><dt>Total</dt><dd>{money(invoice.total)}</dd></div>
        <div><dt>Paid</dt><dd>{money(invoice.amountPaid)}</dd></div>
        <div className="inv-balance"><dt>Balance to pay</dt><dd>{money(invoice.balance)}</dd></div>
      </dl>

      {invoice.payments.length > 0 && (
        <section className="inv-section">
          <h2>Payments received</h2>
          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr><th>Date</th><th>Method</th><th>Reference</th><th className="inv-num">Amount</th></tr>
              </thead>
              <tbody>
                {invoice.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatDay(payment.paidOn)}</td>
                    <td>{METHOD_LABEL[payment.method] || payment.method}</td>
                    <td>{payment.reference || "-"}</td>
                    <td className="inv-num">{money(payment.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {invoice.notes && (
        <section className="inv-section">
          <h2>Notes</h2>
          <p className="inv-text">{invoice.notes}</p>
        </section>
      )}

      <p className="inv-foot">
        Please pay by the due date and quote the invoice number. Thank you for choosing {company.name}.
      </p>

      {children && <div className="inv-extra no-print">{children}</div>}
    </article>
  );
}

export default Invoice;
