// Owner: Dulni (Customer). Submit a service request and track its status.
// Data comes from my backend: /api/customers/service-requests and /api/customers/locations.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import {
  serviceCategories,
  pestCategories,
  priorityOptions,
  getNameById,
  getPriorityLabel,
  getStatusLabel,
  formatDateTime,
} from "./requestOptions";
import "./customer.css";

// Empty form. Field names follow the data contract (INTERIM_PLAN section 3).
const emptyForm = {
  locationId: "",
  serviceCategoryId: "",
  pestCategoryIds: [],
  priority: "medium",
  description: "",
};

function ServiceRequests() {
  const [requests, setRequests] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  // Changing reloadKey makes the effect below load everything again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  // Load my requests and my locations (both at the same time)
  // when the page opens, and again every time reload() is called
  useEffect(() => {
    let ignore = false; // stops an old, slow reply from overwriting a newer one

    Promise.all([
      api.get("/api/customers/service-requests"),
      api.get("/api/customers/locations"),
    ])
      .then(([requestData, locationData]) => {
        if (!ignore) {
          setRequests(requestData);
          setLocations(locationData);
          setError("");
        }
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
  }, [reloadKey]);

  const activeLocations = locations.filter((location) => location.status === "active");

  // Location name for the table (archived locations are still found by id)
  function getLocationName(locationId) {
    const location = locations.find((item) => item.id === locationId);
    return location ? location.name : "-";
  }

  function handleChange(event) {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  }

  // Adds the pest ID if it is not ticked yet, removes it if it is
  function handlePestChange(pestId) {
    setFormData({
      ...formData,
      pestCategoryIds: formData.pestCategoryIds.includes(pestId)
        ? formData.pestCategoryIds.filter((item) => item !== pestId)
        : [...formData.pestCategoryIds, pestId],
    });
  }

  // POST /api/customers/service-requests. The server adds customerId,
  // status "pending" and the timestamps; we only send the form fields.
  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (formData.pestCategoryIds.length === 0) {
      setError("Please select at least one pest type.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await api.post("/api/customers/service-requests", formData);
      setFormData(emptyForm);
      setMessage("Your service request has been submitted. Our team will schedule an inspection.");
      reload();
    } catch (err) {
      setError(err.message); // e.g. "Choose one of your active service locations"
    } finally {
      setSaving(false);
    }
  }

  // PATCH /api/customers/service-requests/:id/cancel (only while "pending")
  async function handleCancel(request) {
    if (!window.confirm("Cancel this service request?")) {
      return;
    }
    setError("");
    setMessage("");
    try {
      await api.patch(`/api/customers/service-requests/${request.id}/cancel`);
      setMessage("Service request cancelled.");
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <LoadingSpinner text="Loading service requests..." />;
  }

  return (
    <div className="cu-page">
      <Card title="Create a service request">
        {message && <p className="cu-success" role="status">{message}</p>}
        <ErrorMessage message={error} />

        {activeLocations.length === 0 ? (
          <EmptyState message="Add an active service location first under My Locations." />
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="cu-form-grid">
              <div className="field">
                <label htmlFor="request-location">Service location *</label>
                <select id="request-location" name="locationId" value={formData.locationId}
                  onChange={handleChange} required>
                  <option value="">Select a service location</option>
                  {activeLocations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name} - {location.city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="request-category">Service category *</label>
                <select id="request-category" name="serviceCategoryId" value={formData.serviceCategoryId}
                  onChange={handleChange} required>
                  <option value="">Select a service category</option>
                  {serviceCategories.map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
              </div>

              <div className="cu-full cu-pest-group">
                <span className="cu-label">Pest type(s) *</span>
                <div className="cu-pests">
                  {pestCategories.map((pest) => (
                    <label className="cu-pest" key={pest.id}>
                      <input
                        type="checkbox"
                        checked={formData.pestCategoryIds.includes(pest.id)}
                        onChange={() => handlePestChange(pest.id)}
                      />
                      {pest.name}
                    </label>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="request-priority">Priority *</label>
                <select id="request-priority" name="priority" value={formData.priority} onChange={handleChange}>
                  {priorityOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div className="field cu-full">
                <label htmlFor="request-description">Description *</label>
                <textarea id="request-description" name="description" rows="4" required
                  placeholder="Describe the pest problem and any relevant details..."
                  value={formData.description} onChange={handleChange} />
              </div>
            </div>

            <div className="cu-form-actions">
              <Button type="submit" disabled={saving}>
                {saving ? "Submitting..." : "Submit request"}
              </Button>
            </div>
          </form>
        )}
      </Card>

      <Card
        title="My service requests"
        actions={<Button variant="secondary" small onClick={reload}>Refresh</Button>}
      >
        {requests.length === 0 ? (
          <EmptyState message="Your submitted requests will appear here." />
        ) : (
          <div className="table-wrap">
            <table className="cu-table">
              <thead>
                <tr>
                  <th>Submitted</th>
                  <th>Service</th>
                  <th>Location</th>
                  <th>Pest type(s)</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td>{formatDateTime(request.createdAt)}</td>
                    <td>{getNameById(serviceCategories, request.serviceCategoryId)}</td>
                    <td>{getLocationName(request.locationId)}</td>
                    <td>
                      {request.pestCategoryIds
                        .map((pestId) => getNameById(pestCategories, pestId))
                        .join(", ")}
                    </td>
                    <td>{getPriorityLabel(request.priority)}</td>
                    <td>
                      <StatusBadge status={request.status} label={getStatusLabel(request.status)} />
                    </td>
                    <td>
                      {request.status === "pending" && (
                        <Button variant="ghost" small onClick={() => handleCancel(request)}>Cancel</Button>
                      )}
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

export default ServiceRequests;
