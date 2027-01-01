// Owner: Dulni (Customer). My profile: who I am, how to contact me, and my account.
// Data comes from my backend: GET/PATCH /api/customers/profile (customers/{customerId}).
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import StatCard from "../../components/common/StatCard";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import "./customer.css";

const CONTACT_METHODS = [
  { value: "phone", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
];

// Initials for the round avatar, e.g. "Dulni Withanaarachchi" -> "DW"
function initials(name) {
  const parts = (name || "?").trim().split(/\s+/);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// "2026-12-07T..." -> "December 2026"
function monthYear(isoText) {
  return isoText
    ? new Date(isoText).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    : "-";
}

// The editable fields, taken from the profile
function formFrom(profile) {
  return {
    displayName: profile.displayName || "",
    customerType: profile.customerType || "individual",
    organizationName: profile.organizationName || "",
    contactPerson: profile.contactPerson || "",
    contactNumber: profile.contactNumber || "",
    alternateNumber: profile.alternateNumber || "",
    preferredContactMethod: profile.preferredContactMethod || "phone",
  };
}

// One "label: value" line in the details list
function DetailRow({ label, value }) {
  return (
    <div className="cu-detail-row">
      <dt>{label}</dt>
      <dd>{value || <span className="text-muted">Not provided</span>}</dd>
    </div>
  );
}

function CustomerProfile() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState(null);
  const [saving, setSaving] = useState(false);

  // Load my profile once when the page opens
  useEffect(() => {
    let ignore = false;
    api
      .get("/api/customers/profile")
      .then((data) => {
        if (!ignore) setProfile(data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  function startEditing() {
    setFormData(formFrom(profile));
    setEditing(true);
    setMessage("");
    setError("");
  }

  function cancelEditing() {
    setEditing(false);
    setError("");
  }

  function handleChange(event) {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  }

  // PATCH /api/customers/profile; the server replies with the updated profile
  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await api.patch("/api/customers/profile", formData);
      setProfile(updated);
      setEditing(false);
      setMessage("Your profile has been updated.");
    } catch (err) {
      setError(err.message); // e.g. "Contact number is not a valid phone number"
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingSpinner text="Loading your profile..." />;
  }
  if (!profile) {
    return <ErrorMessage message={error || "Your profile could not be loaded."} />;
  }

  const isOrganization = profile.customerType === "organization";
  const contactMethodLabel =
    CONTACT_METHODS.find((method) => method.value === profile.preferredContactMethod)?.label || "Phone call";

  return (
    <div className="cu-page">
      {/* Header: avatar, name, organization, email, status */}
      <section className="cu-profile-hero">
        <div className="cu-avatar" aria-hidden="true">{initials(profile.displayName)}</div>
        <div className="cu-profile-identity">
          <h2>{profile.displayName}</h2>
          <p>{isOrganization ? profile.organizationName : "Individual customer"}</p>
          <p className="cu-profile-meta">
            {profile.email} · Customer since {monthYear(profile.createdAt)}
          </p>
        </div>
        <div className="cu-profile-hero-side">
          <StatusBadge status={profile.status || "active"} />
          {!editing && (
            <Button variant="secondary" onClick={startEditing}>Edit profile</Button>
          )}
        </div>
      </section>

      {message && <p className="cu-success" role="status">{message}</p>}
      {!editing && <ErrorMessage message={error} />}

      {/* Activity summary */}
      <div className="grid-cards">
        <StatCard label="Active locations" value={profile.stats.activeLocations} icon="L" tone="primary" />
        <StatCard label="Active requests" value={profile.stats.activeRequests} icon="A" tone="accent" />
        <StatCard label="Completed requests" value={profile.stats.completedRequests} icon="C" tone="secondary" />
        <StatCard label="Total requests" value={profile.stats.totalRequests} icon="T" tone="primary" />
      </div>

      <div className="cu-profile-grid">
        {/* Left: contact details (view or edit) */}
        <Card title={editing ? "Edit contact details" : "Contact details"}>
          {editing ? (
            <form onSubmit={handleSubmit}>
              <ErrorMessage message={error} />

              <fieldset className="cu-segmented">
                <legend className="cu-label">Customer type *</legend>
                {[
                  { value: "individual", label: "Individual / home" },
                  { value: "organization", label: "Business / organization" },
                ].map((option) => (
                  <label
                    key={option.value}
                    className={formData.customerType === option.value ? "cu-segment cu-segment-active" : "cu-segment"}
                  >
                    <input
                      type="radio"
                      name="customerType"
                      value={option.value}
                      checked={formData.customerType === option.value}
                      onChange={handleChange}
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>

              <div className="cu-form-grid">
                <Input id="displayName" name="displayName" label="Full name *" autoComplete="name"
                  value={formData.displayName} onChange={handleChange} required maxLength={80} />
                {formData.customerType === "organization" && (
                  <Input id="organizationName" name="organizationName" label="Organization name *"
                    autoComplete="organization" value={formData.organizationName}
                    onChange={handleChange} required maxLength={120} />
                )}
                <Input id="contactPerson" name="contactPerson" label="Contact person"
                  placeholder="Who our team should ask for" value={formData.contactPerson}
                  onChange={handleChange} maxLength={80} />
                <Input id="contactNumber" name="contactNumber" label="Contact number *" type="tel"
                  autoComplete="tel" placeholder="e.g. 077 123 4567" value={formData.contactNumber}
                  onChange={handleChange} required />
                <Input id="alternateNumber" name="alternateNumber" label="Alternate number" type="tel"
                  placeholder="Optional" value={formData.alternateNumber} onChange={handleChange} />
                <div className="field">
                  <label htmlFor="preferredContactMethod">Preferred contact method</label>
                  <select id="preferredContactMethod" name="preferredContactMethod"
                    value={formData.preferredContactMethod} onChange={handleChange}>
                    {CONTACT_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>{method.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="cu-form-actions">
                <Button variant="ghost" onClick={cancelEditing} disabled={saving}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</Button>
              </div>
            </form>
          ) : (
            <dl className="cu-details">
              <DetailRow label="Full name" value={profile.displayName} />
              <DetailRow label="Customer type" value={isOrganization ? "Business / organization" : "Individual / home"} />
              {isOrganization && <DetailRow label="Organization" value={profile.organizationName} />}
              <DetailRow label="Contact person" value={profile.contactPerson} />
              <DetailRow label="Contact number" value={profile.contactNumber} />
              <DetailRow label="Alternate number" value={profile.alternateNumber} />
              <DetailRow label="Preferred contact" value={contactMethodLabel} />
            </dl>
          )}
        </Card>

        {/* Right: account information and shortcuts */}
        <div className="cu-page">
          <Card title="Account">
            <dl className="cu-details">
              <DetailRow label="Login email" value={profile.email} />
              <DetailRow label="Customer ID" value={profile.id} />
              <DetailRow label="Member since" value={monthYear(profile.createdAt)} />
              <DetailRow
                label="Last updated"
                value={profile.updatedAt ? new Date(profile.updatedAt).toLocaleString() : null}
              />
            </dl>
            <p className="text-muted cu-profile-note">
              To change your login email or password, please contact PCI Colombo.
            </p>
          </Card>

          <Card title="Quick links">
            <div className="cu-quick-actions">
              <Button onClick={() => navigate("/customer/service-requests?tab=new")}>New service request</Button>
              <Button variant="secondary" onClick={() => navigate("/customer/locations")}>My locations</Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default CustomerProfile;
