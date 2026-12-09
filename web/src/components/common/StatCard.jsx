import Card from "./Card";
import "./common.css";

// KPI card for dashboards: round tinted icon, label and a big number.
// tone: "primary" | "accent" | "secondary"
// Example: <StatCard label="Pending requests" value={3} icon="R" tone="accent" />
function StatCard({ label, value, icon, tone = "primary" }) {
  return (
    <Card className="stat-card">
      <div className={`stat-icon stat-icon-${tone}`} aria-hidden="true">
        {icon}
      </div>
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value">{value}</p>
      </div>
    </Card>
  );
}

export default StatCard;
