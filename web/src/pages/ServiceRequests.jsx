import { useState } from "react";
import "./ServiceRequests.css";
import {
  serviceCategories,
  pestCategories,
  priorityOptions,
  getNameById,
  getPriorityLabel,
  getStatusLabel,
} from "./requestOptions";

// Empty form. Field names follow the shared data contract (INTERIM_PLAN section 3).
const emptyForm = {
  locationId: "",
  serviceCategoryId: "",
  pestCategoryIds: [],
  priority: "medium",
  description: "",
};

function ServiceRequests({ locations = [], requests = [], setRequests }) {
  const [formData, setFormData] = useState(emptyForm);
  const [message, setMessage] = useState("");

  const activeLocations = locations.filter(
    (location) => location.status === "active"
  );

  // Finds the location name for a request (shown in the table).
  const getLocationName = (locationId) => {
    const location = locations.find(
      (item) => String(item.id) === String(locationId)
    );
    return location ? location.name : "-";
  };

  const handleChange = (event) => {
    setFormData((previous) => ({
      ...previous,
      [event.target.name]: event.target.value
    }));
  };

  // Adds the pest ID if it is not ticked yet, removes it if it is.
  const handlePestChange = (pestId) => {
    setFormData((previous) => ({
      ...previous,
      pestCategoryIds: previous.pestCategoryIds.includes(pestId)
        ? previous.pestCategoryIds.filter((item) => item !== pestId)
        : [...previous.pestCategoryIds, pestId]
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (formData.pestCategoryIds.length === 0) {
      setMessage("Please select at least one pest type.");
      return;
    }

    const location = activeLocations.find(
      (item) => String(item.id) === formData.locationId
    );

    if (!location) {
      setMessage("Please select an active service location.");
      return;
    }

    // Saved in React state for now. The backend will save it in Firestore later.
    setRequests((previous) => [{
      id: Date.now(),
      ...formData,
      status: "pending",
      createdAt: new Date().toISOString()
    }, ...previous]);

    setFormData(emptyForm);

    setMessage("Your service request has been added.");
  };

  return (
    <div className="service-requests-page">
      <div className="requests-heading">
        <div>
          <h2>Service Requests</h2>
          <p>Submit a pest control service request and track its status.</p>
        </div>
      </div>

      <section className="request-form-card">
        <h3>Create a Service Request</h3>

        {activeLocations.length === 0 && (
          <p className="request-notice">
            Add an active service location first under Service Locations.
          </p>
        )}

        <form onSubmit={handleSubmit}>
          <div className="request-form-grid">
            <div className="request-field">
              <label htmlFor="request-location">Service Location *</label>
              <select
                id="request-location"
                name="locationId"
                value={formData.locationId}
                onChange={handleChange}
                required
              >
                <option value="">Select a service location</option>
                {activeLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name} - {location.city}
                  </option>
                ))}
              </select>
            </div>

            <div className="request-field">
              <label htmlFor="request-category">Service Category *</label>
              <select
                id="request-category"
                name="serviceCategoryId"
                value={formData.serviceCategoryId}
                onChange={handleChange}
                required
              >
                <option value="">Select a service category</option>
                {serviceCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="request-field request-full-width">
              <label>Pest Type(s) *</label>
              <div className="pest-options">
                {pestCategories.map((pest) => (
                  <label className="pest-option" key={pest.id}>
                    <input
                      type="checkbox"
                      checked={formData.pestCategoryIds.includes(pest.id)}
                      onChange={() => handlePestChange(pest.id)}
                    />
                    <span>{pest.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="request-field">
              <label htmlFor="request-priority">Priority *</label>
              <select
                id="request-priority"
                name="priority"
                value={formData.priority}
                onChange={handleChange}
              >
                {priorityOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="request-field request-full-width">
              <label htmlFor="request-description">Description *</label>
              <textarea
                id="request-description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Describe the pest problem and any relevant details..."
                rows="4"
                required
              />
            </div>
          </div>

          {message && <p className="request-message" role="status">{message}</p>}

          <div className="request-form-actions">
            <button type="submit" disabled={activeLocations.length === 0}>
              Submit Request
            </button>
          </div>
        </form>
      </section>

      <section className="request-history-card">
        <h3>My Service Requests</h3>

        {requests.length === 0 ? (
          <div className="requests-empty">
            <h4>No Service Requests Yet</h4>
            <p>Your submitted requests will appear here.</p>
          </div>
        ) : (
          <div className="requests-table-wrapper">
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Location</th>
                  <th>Pest Type(s)</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td>{getNameById(serviceCategories, request.serviceCategoryId)}</td>
                    <td>{getLocationName(request.locationId)}</td>
                    <td>
                      {request.pestCategoryIds
                        .map((pestId) => getNameById(pestCategories, pestId))
                        .join(", ")}
                    </td>
                    <td>{getPriorityLabel(request.priority)}</td>
                    <td>
                      <span className="request-status">
                        {getStatusLabel(request.status)}
                      </span>
                    </td>
                    <td>{new Date(request.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default ServiceRequests;
