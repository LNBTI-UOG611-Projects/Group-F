// Owner: Dulni (Customer). My service locations: list, add, edit, archive and unarchive.
// Tabs: Active | Archived (the tab is kept in the address, ?tab=archived)
// Data comes from my backend: /api/customers/locations (INTERIM_PLAN section 4).
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import LocationMap from "./LocationMap";
import { useConfirm } from "../../components/common/feedback";
import { matchesSearch } from "./requestOptions";
import "./customer.css";

// Empty form. Field names follow the data contract (INTERIM_PLAN section 3).
const emptyForm = {
  name: "",
  addressLine1: "",
  city: "",
  contactPerson: "",
  contactNumber: "",
  notes: "",
  latitude: null, // map pin (optional)
  longitude: null,
};

// Search and filter settings when nothing is filtered
const noFilters = { search: "", city: "all", pin: "all", sortBy: "name" };

// Link that opens the pin on the OpenStreetMap website
function mapLink(location) {
  return `https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=18/${location.latitude}/${location.longitude}`;
}

function ServiceLocations() {
  const confirm = useConfirm(); // our own confirmation pop-up (not the browser's)
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null); // null = adding a new location
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  // Changing reloadKey makes the effect below load the list again
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  // Load my locations from the server (GET /api/customers/locations)
  // when the page opens, and again every time reload() is called
  useEffect(() => {
    let ignore = false; // stops an old, slow reply from overwriting a newer one

    api
      .get("/api/customers/locations")
      .then((data) => {
        if (!ignore) {
          setLocations(data);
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
  const archivedLocations = locations.filter((location) => location.status === "archived");

  // Search box, filters and sort order for the list
  const [filters, setFilters] = useState(noFilters);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones: show the drop-downs?
  const changeFilter = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });

  // Which tab is open comes from the address: /customer/locations?tab=archived
  const [searchParams, setSearchParams] = useSearchParams();
  const showingArchived = searchParams.get("tab") === "archived";
  function showTab(tabId) {
    setSearchParams(tabId === "archived" ? { tab: "archived" } : {});
    closeForm(); // an open add/edit form belongs to the Active tab
    setFilters(noFilters); // each tab has its own cities
    setMessage("");
    setError("");
  }

  function handleChange(event) {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  }

  function openAddForm() {
    setFormData(emptyForm);
    setEditingId(null);
    setShowForm(true);
    setMessage("");
  }

  function openEditForm(location) {
    setFormData({
      name: location.name,
      addressLine1: location.addressLine1,
      city: location.city,
      contactPerson: location.contactPerson,
      contactNumber: location.contactNumber,
      notes: location.notes || "",
      latitude: location.latitude ?? null,
      longitude: location.longitude ?? null,
    });
    setEditingId(location.id);
    setShowForm(true);
    setMessage("");
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
  }

  // Add (POST) or edit (PATCH), then reload the list
  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await api.patch(`/api/customers/locations/${editingId}`, formData);
        setMessage("Location updated.");
      } else {
        await api.post("/api/customers/locations", formData);
        setMessage("Location added.");
      }
      closeForm();
      reload();
    } catch (err) {
      setError(err.message); // e.g. "City is required"
    } finally {
      setSaving(false);
    }
  }

  // Archive (we never delete records), then reload the list
  async function handleArchive(location) {
    const ok = await confirm({
      title: "Archive this location?",
      message: `"${location.name}" will move to the Archived tab. You can restore it later.`,
      confirmLabel: "Archive",
      tone: "danger",
    });
    if (!ok) {
      return;
    }
    setError("");
    try {
      await api.patch(`/api/customers/locations/${location.id}/archive`);
      setMessage(`"${location.name}" was archived. You can restore it from the Archived tab.`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  // Unarchive: the location becomes active again and can be used for requests
  async function handleUnarchive(location) {
    setError("");
    try {
      await api.patch(`/api/customers/locations/${location.id}/unarchive`);
      setMessage(`"${location.name}" was restored to your active locations.`);
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  // "+ Add location" only on the Active tab
  const addButton = !showForm && !showingArchived && (
    <Button onClick={openAddForm}>+ Add location</Button>
  );
  // 1. the open tab's locations, 2. search and filters, 3. sort
  const tabLocations = showingArchived ? archivedLocations : activeLocations;
  const cities = [...new Set(tabLocations.map((location) => location.city))].sort();
  const shownLocations = tabLocations
    .filter((location) =>
      matchesSearch(filters.search, [location.name, location.addressLine1, location.city, location.contactPerson])
    )
    .filter((location) => filters.city === "all" || location.city === filters.city)
    .filter((location) => {
      if (filters.pin === "with") return location.latitude != null;
      if (filters.pin === "without") return location.latitude == null;
      return true;
    })
    .sort((a, b) => {
      if (filters.sortBy === "newest") return (b.createdAt || "").localeCompare(a.createdAt || "");
      if (filters.sortBy === "oldest") return (a.createdAt || "").localeCompare(b.createdAt || "");
      return a.name.localeCompare(b.name); // "name": A to Z
    });
  const filtering =
    filters.search !== "" || filters.city !== "all" || filters.pin !== "all" || filters.sortBy !== "name";

  return (
    <div className="cu-page">
      {showForm && (
        <Card title={editingId ? "Edit location" : "Add a location"}>
          <form onSubmit={handleSubmit}>
            <div className="cu-form-grid">
              <Input id="name" name="name" label="Location name *" placeholder="e.g. Home, Office"
                value={formData.name} onChange={handleChange} required />
              <Input id="city" name="city" label="City *" value={formData.city}
                onChange={handleChange} required />
              <div className="cu-full">
                <Input id="addressLine1" name="addressLine1" label="Address *"
                  value={formData.addressLine1} onChange={handleChange} required />
              </div>
              <Input id="contactPerson" name="contactPerson" label="Contact person *"
                value={formData.contactPerson} onChange={handleChange} required />
              <Input id="contactNumber" name="contactNumber" label="Contact number *" type="tel"
                value={formData.contactNumber} onChange={handleChange} required />
              <div className="cu-full">
                <Input id="notes" name="notes" label="Notes" placeholder="Optional"
                  value={formData.notes} onChange={handleChange} />
              </div>
              <div className="cu-full">
                <LocationMap
                  latitude={formData.latitude}
                  longitude={formData.longitude}
                  onChange={(latitude, longitude) => setFormData((current) => ({ ...current, latitude, longitude }))}
                />
              </div>
            </div>

            <div className="cu-form-actions">
              <Button variant="ghost" onClick={closeForm} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Save location"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Tabs */}
      <div className="cu-tabs" role="tablist" aria-label="Service locations">
        <button type="button" role="tab" aria-selected={!showingArchived}
          className={showingArchived ? "cu-tab" : "cu-tab cu-tab-active"} onClick={() => showTab("active")}>
          Active <span className="cu-tab-count">{activeLocations.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={showingArchived}
          className={showingArchived ? "cu-tab cu-tab-active" : "cu-tab"} onClick={() => showTab("archived")}>
          Archived <span className="cu-tab-count">{archivedLocations.length}</span>
        </button>
      </div>

      <Card title={showingArchived ? "Archived locations" : "My Locations"} actions={addButton}>
        {message && <p className="cu-success" role="status">{message}</p>}
        <ErrorMessage message={error} />

        {!loading && tabLocations.length > 0 && (
          <>
            <div className={filtersOpen ? "cu-filters cu-filters-open" : "cu-filters"}>
              <div className="field cu-filter-search">
                <label htmlFor="location-search">Search</label>
                <input id="location-search" type="search" name="search" value={filters.search}
                  onChange={changeFilter} placeholder="Name, address, city or contact person" />
              </div>
              {/* Phones only: the drop-downs fold away behind this button */}
              <div className="cu-filter-toggle">
                <Button variant="secondary" small onClick={() => setFiltersOpen(!filtersOpen)}>
                  {filtersOpen ? "Hide filters" : "Filters"}
                </Button>
              </div>
              <div className="field cu-filter-extra">
                <label htmlFor="location-city">City</label>
                <select id="location-city" name="city" value={filters.city} onChange={changeFilter}>
                  <option value="all">All cities</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
              </div>
              <div className="field cu-filter-extra">
                <label htmlFor="location-pin">Map pin</label>
                <select id="location-pin" name="pin" value={filters.pin} onChange={changeFilter}>
                  <option value="all">Any</option>
                  <option value="with">With map pin</option>
                  <option value="without">Without map pin</option>
                </select>
              </div>
              <div className="field cu-filter-extra">
                <label htmlFor="location-sort">Sort by</label>
                <select id="location-sort" name="sortBy" value={filters.sortBy} onChange={changeFilter}>
                  <option value="name">Name (A to Z)</option>
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </div>
            </div>
            <div className="cu-filter-summary">
              <span role="status">
                Showing {shownLocations.length} of {tabLocations.length} location{tabLocations.length === 1 ? "" : "s"}
              </span>
              {filtering && (
                <Button variant="ghost" small onClick={() => setFilters(noFilters)}>Clear filters</Button>
              )}
            </div>
          </>
        )}

        {loading ? (
          <LoadingSpinner text="Loading locations..." />
        ) : tabLocations.length === 0 ? (
          !error && (
            <EmptyState
              message={
                showingArchived
                  ? "You have no archived locations."
                  : "You have no active service locations. Add one to request a service."
              }
            />
          )
        ) : shownLocations.length === 0 ? (
          <EmptyState message="No locations match your search or filters." />
        ) : (
          <div className="table-wrap">
            <table className="cu-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Address</th>
                  <th>City</th>
                  <th>Contact</th>
                  <th>Map</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shownLocations.map((location) => (
                  <tr key={location.id}>
                    <td>{location.name}</td>
                    <td>{location.addressLine1}</td>
                    <td>{location.city}</td>
                    <td>
                      {location.contactPerson}
                      <br />
                      <span className="text-muted">{location.contactNumber}</span>
                    </td>
                    <td>
                      {location.latitude != null ? (
                        <a href={mapLink(location)} target="_blank" rel="noreferrer">View</a>
                      ) : (
                        <span className="text-muted">-</span>
                      )}
                    </td>
                    <td><StatusBadge status={location.status} /></td>
                    <td>
                      <div className="cu-row-actions">
                        {showingArchived ? (
                          <Button variant="secondary" small onClick={() => handleUnarchive(location)}>
                            Unarchive
                          </Button>
                        ) : (
                          <>
                            <Button variant="secondary" small onClick={() => openEditForm(location)}>Edit</Button>
                            <Button variant="ghost" small onClick={() => handleArchive(location)}>Archive</Button>
                          </>
                        )}
                      </div>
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

export default ServiceLocations;
