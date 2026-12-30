import { Link } from "react-router-dom";
import Card from "./Card";
import "./common.css";

// KPI card for dashboards: round tinted icon, label and a big number.
// tone: "primary" | "accent" | "secondary"
// to (optional): a page address. With it, the whole card is a link to that page.
// Example: <StatCard label="Pending requests" value={3} icon="R" tone="accent" to="/main-admin/reports" />
function StatCard({ label, value, icon, tone = "primary", to }) {
  const card = (
    <Card className={to ? "stat-card stat-card-clickable" : "stat-card"}>
      <div className={`stat-icon stat-icon-${tone}`} aria-hidden="true">
        {icon}
      </div>
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value">{value}</p>
      </div>
    </Card>
  );

  if (!to) return card;

  return (
    <Link to={to} className="stat-card-link" aria-label={`${label}: ${value}. Open`}>
      {card}
    </Link>
  );
}

export default StatCard;
