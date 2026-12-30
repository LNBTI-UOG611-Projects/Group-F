// Owner: Yasasmi (shared). Small helpers for showing invoices and money.

export const METHOD_LABEL = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  card_machine: "Card machine",
  cheque: "Cheque",
};

// 12500 -> "LKR 12,500.00"
export function formatMoney(value, currency = "LKR") {
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  return `${currency} ${number.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "2026-12-30" -> "30 Dec 2026" (a plain date, no time zone shift)
export function formatDay(text) {
  if (!text) return "-";
  return new Date(`${text}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

// The status the person should see: overdue wins over unpaid / partly paid
export function shownStatus(invoice) {
  return invoice.overdue ? "overdue" : invoice.status;
}
