import { useState } from "react";
import "./ServiceRequests.css";

const serviceCategories = ["General Pest Control", "Termite Control", "Rodent Control", "Mosquito Control"];
const pestCategories = ["Ants", "Cockroaches", "Termites", "Rats and Mice", "Mosquitoes", "Bed Bugs", "Other"];

function ServiceRequests({ locations = [], requests = [], setRequests }) {
  const [formData, setFormData] = useState({
    locationId: "", serviceCategory: "", pestCategories: [],
    priority: "Medium", description: ""
  });
  const [message, setMessage] = useState("");

  const activeLocations = locations.filter(
    (location) => location.status === "active"
  );

  const handleChange = (event) => {
    setFormData((previous) => ({
      ...previous,
      [event.target.name]: event.target.value
    }));
  };

  const handlePestChange = (pest) => {
    setFormData((previous) => ({
      ...previous,
      pestCategories: previous.pestCategories.includes(pest)
        ? previous.pestCategories.filter((item) => item !== pest)
        : [...previous.pestCategories, pest]
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (formData.pestCategories.length === 0) {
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

    setRequests((previous) => [{
      id: Date.now(),
      ...formData,
      locationName: location.name,
      status: "Pending",
      submittedAt: new Date().toLocaleString()
    }, ...previous]);

    setFormData({
      locationId: "", serviceCategory: "", pestCategories: [],
      priority: "Medium", description: ""
    });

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
                name="serviceCategory"
                value={formData.serviceCategory}
                onChange={handleChange}
                required
              >
                <option value="">Select a service category</option>
                {serviceCategories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </div>

            <div className="request-field request-full-width">
              <label>Pest Type(s) *</label>
              <div className="pest-options">
                {pestCategories.map((pest) => (
                  <label className="pest-option" key={pest}>
                    <input
                      type="checkbox"
                      checked={formData.pestCategories.includes(pest)}
                      onChange={() => handlePestChange(pest)}
                    />
                    <span>{pest}</span>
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
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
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
                    <td>{request.serviceCategory}</td>
                    <td>{request.locationName}</td>
                    <td>{request.pestCategories.join(", ")}</td>
                    <td>{request.priority}</td>
                    <td><span className="request-status">{request.status}</span></td>
                    <td>{request.submittedAt}</td>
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
