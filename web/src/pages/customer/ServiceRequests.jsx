// Owner: Dulni (Customer). Submit, edit and cancel service requests, and track their status.
// Tabs: New request | Active | Completed | Cancelled (the tab is kept in the address, ?tab=...)
// Data comes from my backend: /api/customers/service-requests and /api/customers/locations.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import InfoModal from "./InfoModal";
import HouseholdSafetyFields from "./HouseholdSafetyFields";
import { useConfirm } from "../../components/common/feedback";
import PhotoPicker from "./PhotoPicker";
import PhotoViewer from "./PhotoViewer";
import { shrinkPhoto, uploadPhoto, listPhotos, loadPhotoUrl, deletePhoto } from "./photoApi";
import {
  OTHER_ID,
  serviceCategories,
  pestCategories,
  priorityOptions,
  getPriorityLabel,
  getStatusLabel,
  getServiceLabel,
  getPestLabels,
  canChangeRequest,
  formatDateRange,
  formatTimeRange,
  todayText,
  matchesSearch,
  statusLabels,
  REQUEST_TABS,
  LOCKED_TITLE,
  LOCKED_MESSAGE,
} from "./requestOptions";
import "./customer.css";

// "2026-12-11T06:05:23Z" -> "11 Dec 2026" and "11:35 AM" (two lines in the table)
const formatDay = (isoText) =>
  isoText ? new Date(isoText).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "-";
const formatTime = (isoText) =>
  isoText ? new Date(isoText).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";

// Search and filter settings when nothing is filtered
const noFilters = {
  search: "",
  locationId: "all",
  serviceCategoryId: "all",
  pestId: "all",
  priority: "all",
  status: "all",
  sortBy: "newest",
};

// Order used for "Priority (high first)"
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

// Empty form. Field names follow the data contract (INTERIM_PLAN section 3).
const emptyForm = {
  locationId: "",
  floorNumber: "", // optional
  preferredStartDate: "", // "YYYY-MM-DD"
  preferredEndDate: "",
  preferredTimeFrom: "", // "HH:MM"
  preferredTimeTo: "",
  serviceCategoryId: "",
  otherServiceCategory: "", // only used when the category is "Other"
  pestCategoryIds: [], // always one pest: each pest needs a different chemical treatment
  otherPestType: "", // only used when "Other" pest is chosen
  priority: "medium",
  description: "",
  householdSafety: {}, // "Who is at the premises?" answers (HouseholdSafetyFields.jsx)
};

function ServiceRequests() {
  const confirm = useConfirm(); // our own confirmation pop-up (not the browser's)
  const [requests, setRequests] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [formData, setFormData] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null); // null = new request
  const [saving, setSaving] = useState(false);
  const [showLockedPopup, setShowLockedPopup] = useState(false);
  // Older requests could have several pests. When editing one, we remember their names
  // (e.g. "Rats, Bed Bugs") to tell the customer that only one pest is kept now.
  const [oldPestNames, setOldPestNames] = useState("");

  // Photos: new ones chosen in the form, saved ones of the request being edited,
  // and the request whose photos are open in the viewer
  const [newPhotos, setNewPhotos] = useState([]);
  const [savedPhotos, setSavedPhotos] = useState([]); // [{ id, url }]
  const [viewingPhotosOf, setViewingPhotosOf] = useState(null);

  // Free the saved photos' temporary addresses when leaving the page
  const savedPhotosRef = useRef([]);
  useEffect(() => {
    savedPhotosRef.current = savedPhotos;
  }, [savedPhotos]);
  useEffect(() => () => savedPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  // Which tab is open comes from the address, e.g. /customer/service-requests?tab=completed
  const [searchParams, setSearchParams] = useSearchParams();
  const tabInAddress = searchParams.get("tab");
  const activeTab = REQUEST_TABS.some((tab) => tab.id === tabInAddress) ? tabInAddress : "active";
  // Search box, filters and sort order for the lists
  const [filters, setFilters] = useState(noFilters);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones: show the drop-downs?
  const changeFilter = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });

  const showTab = (tabId) => {
    setSearchParams({ tab: tabId });
    setFilters((current) => ({ ...current, status: "all" })); // each tab has its own statuses
  };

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
    const { name, value } = event.target;
    const changes = { [name]: value };
    // A new start date after the chosen end date: clear the end date
    if (name === "preferredStartDate" && formData.preferredEndDate && formData.preferredEndDate < value) {
      changes.preferredEndDate = "";
    }
    setFormData({ ...formData, ...changes });
  }

  // Only one pest per request (each pest needs a different chemical treatment).
  // We still save it as an array with one ID, because the data contract says pestCategoryIds (array).
  function handlePestChange(pestId) {
    setFormData({
      ...formData,
      pestCategoryIds: [pestId],
      otherPestType: pestId === OTHER_ID ? formData.otherPestType : "", // typed pest only for "Other"
    });
  }

  // Edit: only "pending" requests. Otherwise show the pop-up message.
  function startEdit(request) {
    if (!canChangeRequest(request)) {
      setShowLockedPopup(true);
      return;
    }
    setFormData({
      locationId: request.locationId,
      floorNumber: request.floorNumber || "",
      preferredStartDate: request.preferredStartDate || "",
      preferredEndDate: request.preferredEndDate || "",
      preferredTimeFrom: request.preferredTimeFrom || "",
      preferredTimeTo: request.preferredTimeTo || "",
      serviceCategoryId: request.serviceCategoryId,
      otherServiceCategory: request.otherServiceCategory || "",
      pestCategoryIds: (request.pestCategoryIds || []).slice(0, 1), // older requests may have more than one
      otherPestType: request.otherPestType || "",
      priority: request.priority,
      description: request.description,
      householdSafety: request.householdSafety || {},
    });
    setOldPestNames((request.pestCategoryIds || []).length > 1 ? getPestLabels(request) : "");
    setEditingId(request.id);
    setMessage("");
    setError("");
    setNewPhotos([]);
    loadSavedPhotos(request);
    showTab("new"); // the form is on the "New request" tab
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // When editing: load the photos already on the request, to show them in the form
  async function loadSavedPhotos(request) {
    clearSavedPhotos();
    if (!request.photoCount) return;
    try {
      const photos = await listPhotos(request.id);
      const withUrls = await Promise.all(
        photos.map(async (photo) => ({ id: photo.id, url: await loadPhotoUrl(request.id, photo.id) }))
      );
      setSavedPhotos(withUrls);
    } catch (err) {
      setError(err.message);
    }
  }

  function clearSavedPhotos() {
    savedPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    setSavedPhotos([]);
  }

  // Delete a saved photo straight away (while editing a pending request)
  async function handleDeleteSavedPhoto(photoId) {
    const ok = await confirm({
      title: "Delete this photo?",
      message: "The photo will be removed from this request.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deletePhoto(editingId, photoId);
      const photo = savedPhotos.find((item) => item.id === photoId);
      if (photo) URL.revokeObjectURL(photo.url);
      setSavedPhotos(savedPhotos.filter((item) => item.id !== photoId));
      reload(); // the photo count in the list changes
    } catch (err) {
      handleServerError(err);
    }
  }

  function stopEdit() {
    setEditingId(null);
    setOldPestNames("");
    setFormData(emptyForm);
    setNewPhotos([]);
    clearSavedPhotos();
  }

  function discardEdit() {
    stopEdit();
    showTab("active");
  }

  // The server also checks the "pending" rule. If the Sub Admin scheduled
  // the request a moment ago, it replies with the same message: show the pop-up.
  function handleServerError(err) {
    if (err.message === LOCKED_MESSAGE) {
      setShowLockedPopup(true);
      stopEdit();
      reload();
    } else {
      setError(err.message);
    }
  }

  // New request: POST. Edit: PATCH. The server adds customerId, status and timestamps.
  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (formData.pestCategoryIds.length === 0) {
      setError("Please choose a pest type.");
      return;
    }
    if (formData.preferredEndDate < formData.preferredStartDate) {
      setError("The preferred end date must be on or after the start date.");
      return;
    }
    if (formData.preferredTimeTo <= formData.preferredTimeFrom) {
      setError("The preferred time 'to' must be later than 'from'.");
      return;
    }

    setSaving(true);
    setError("");
    let saved;
    try {
      if (editingId) {
        saved = await api.patch(`/api/customers/service-requests/${editingId}`, formData);
      } else {
        saved = await api.post("/api/customers/service-requests", formData);
      }
    } catch (err) {
      handleServerError(err); // e.g. "Choose one of your active service locations"
      setSaving(false);
      return;
    }

    // The request is saved. Now shrink and upload the new photos, one by one.
    let photoProblem = "";
    for (const file of newPhotos) {
      try {
        await uploadPhoto(saved.id, await shrinkPhoto(file));
      } catch (err) {
        photoProblem = err.message;
      }
    }

    setMessage(
      editingId
        ? "Your service request has been updated."
        : "Your service request has been submitted. Our team will schedule an inspection."
    );
    if (photoProblem) {
      setError(`The request was saved, but a photo couldn't be added: ${photoProblem}`);
    }
    stopEdit();
    showTab("active"); // show the saved request in the list
    reload();
    setSaving(false);
  }

  // Cancel: only "pending" requests. Otherwise show the pop-up message.
  async function handleCancel(request) {
    if (!canChangeRequest(request)) {
      setShowLockedPopup(true);
      return;
    }
    const ok = await confirm({
      title: "Cancel this service request?",
      message: "PCI Colombo will not schedule an inspection for it.",
      confirmLabel: "Cancel request",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!ok) {
      return;
    }
    setError("");
    setMessage("");
    try {
      await api.patch(`/api/customers/service-requests/${request.id}/cancel`);
      setMessage("Service request cancelled.");
      if (editingId === request.id) stopEdit();
      reload();
    } catch (err) {
      handleServerError(err);
    }
  }

  if (loading) {
    return <LoadingSpinner text="Loading service requests..." />;
  }

  const today = todayText();
  const otherServiceChosen = formData.serviceCategoryId === OTHER_ID;
  const otherPestChosen = formData.pestCategoryIds.includes(OTHER_ID);

  // Requests shown on the open tab (not used on the "New request" tab)
  const currentTab = REQUEST_TABS.find((tab) => tab.id === activeTab);
  const countFor = (tab) => requests.filter((request) => tab.statuses.includes(request.status)).length;
  const tabRequests = currentTab.statuses
    ? requests.filter((request) => currentTab.statuses.includes(request.status))
    : [];

  // Apply the search box and the filters, then sort
  const shownRequests = tabRequests
    .filter((request) =>
      matchesSearch(filters.search, [
        getServiceLabel(request),
        getPestLabels(request),
        getLocationName(request.locationId),
        request.description,
        request.floorNumber && `floor ${request.floorNumber}`,
        getPriorityLabel(request.priority),
        getStatusLabel(request.status),
      ])
    )
    .filter((request) => filters.locationId === "all" || request.locationId === filters.locationId)
    .filter((request) => filters.serviceCategoryId === "all" || request.serviceCategoryId === filters.serviceCategoryId)
    .filter((request) => filters.pestId === "all" || (request.pestCategoryIds || []).includes(filters.pestId))
    .filter((request) => filters.priority === "all" || request.priority === filters.priority)
    .filter((request) => filters.status === "all" || request.status === filters.status)
    .sort((a, b) => {
      if (filters.sortBy === "oldest") return (a.createdAt || "").localeCompare(b.createdAt || "");
      if (filters.sortBy === "preferred") {
        // soonest preferred date first; requests without one go last
        return (a.preferredStartDate || "9999").localeCompare(b.preferredStartDate || "9999");
      }
      if (filters.sortBy === "priority") {
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      }
      return (b.createdAt || "").localeCompare(a.createdAt || ""); // "newest"
    });
  const filtering = Object.keys(noFilters).some((key) => filters[key] !== noFilters[key]);

  // Locations that appear in this tab's requests (archived ones included), A to Z
  const requestLocationIds = [...new Set(tabRequests.map((request) => request.locationId))].sort(
    (a, b) => getLocationName(a).localeCompare(getLocationName(b))
  );

  // Status choices for this tab (only statuses that have a label)
  const statusChoices = (currentTab.statuses || []).filter((status) => statusLabels[status]);

  return (
    <div className="cu-page">
      {showLockedPopup && (
        <InfoModal
          title={LOCKED_TITLE}
          message={LOCKED_MESSAGE}
          onClose={() => setShowLockedPopup(false)}
        />
      )}

      {viewingPhotosOf && (
        <PhotoViewer requestId={viewingPhotosOf} onClose={() => setViewingPhotosOf(null)} />
      )}

      {/* Tabs */}
      <div className="cu-tabs" role="tablist" aria-label="Service requests">
        {REQUEST_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? "cu-tab cu-tab-active" : "cu-tab"}
            onClick={() => showTab(tab.id)}
          >
            {tab.id === "new" && editingId ? "Edit request" : tab.label}
            {tab.statuses && <span className="cu-tab-count">{countFor(tab)}</span>}
          </button>
        ))}
      </div>

      {message && <p className="cu-success" role="status">{message}</p>}
      <ErrorMessage message={error} />

      {activeTab === "new" ? (
        <Card title={editingId ? "Edit service request" : "Create a service request"}>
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

              {otherServiceChosen && (
                <div className="cu-full">
                  <Input id="otherServiceCategory" name="otherServiceCategory"
                    label="Please type the service you need *" placeholder="e.g. Bird netting"
                    value={formData.otherServiceCategory} onChange={handleChange} required />
                </div>
              )}

              <Input id="floorNumber" name="floorNumber" label="Floor number"
                placeholder="Optional, e.g. Ground or 3" maxLength={20}
                value={formData.floorNumber} onChange={handleChange} />

              <div className="field">
                <label htmlFor="request-priority">Priority *</label>
                <select id="request-priority" name="priority" value={formData.priority} onChange={handleChange}>
                  {priorityOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              {/* Calendar pickers: "min" greys out past dates (and end dates before the start) */}
              <div className="field">
                <label htmlFor="preferredStartDate">Preferred dates: from *</label>
                <input type="date" id="preferredStartDate" name="preferredStartDate" required
                  min={today} value={formData.preferredStartDate} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="preferredEndDate">Preferred dates: to *</label>
                <input type="date" id="preferredEndDate" name="preferredEndDate" required
                  min={formData.preferredStartDate || today} value={formData.preferredEndDate}
                  onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="preferredTimeFrom">Preferred time: from *</label>
                <input type="time" id="preferredTimeFrom" name="preferredTimeFrom" required
                  value={formData.preferredTimeFrom} onChange={handleChange} />
              </div>
              <div className="field">
                <label htmlFor="preferredTimeTo">Preferred time: to *</label>
                <input type="time" id="preferredTimeTo" name="preferredTimeTo" required
                  value={formData.preferredTimeTo} onChange={handleChange} />
              </div>

              <div className="cu-full cu-pest-group">
                <span className="cu-label" id="pest-label">Pest type *</span>
                <span className="text-muted cu-hint">
                  Choose one pest. Each pest needs a different treatment, so please send a separate request for another pest.
                </span>
                {oldPestNames && (
                  <p className="cu-pest-note" role="status">
                    This request had more than one pest ({oldPestNames}). Requests now cover one pest, so choose
                    the one for this request. You can send a new request for the other pest.
                  </p>
                )}
                <div className="cu-pests" role="radiogroup" aria-labelledby="pest-label">
                  {pestCategories.map((pest) => (
                    <label className="cu-pest" key={pest.id}>
                      <input
                        type="radio"
                        name="pestCategoryId"
                        checked={formData.pestCategoryIds.includes(pest.id)}
                        onChange={() => handlePestChange(pest.id)}
                      />
                      {pest.name}
                    </label>
                  ))}
                </div>
              </div>

              {otherPestChosen && (
                <div className="cu-full">
                  <Input id="otherPestType" name="otherPestType"
                    label="Please type the pest *" placeholder="e.g. Ants"
                    value={formData.otherPestType} onChange={handleChange} required />
                </div>
              )}

              <HouseholdSafetyFields
                value={formData.householdSafety}
                onChange={(householdSafety) => setFormData({ ...formData, householdSafety })}
              />

              <div className="cu-full">
                <PhotoPicker
                  newFiles={newPhotos}
                  onNewFilesChange={setNewPhotos}
                  savedPhotos={savedPhotos}
                  onDeleteSaved={handleDeleteSavedPhoto}
                />
              </div>

              <div className="field cu-full">
                <label htmlFor="request-description">Description *</label>
                <textarea id="request-description" name="description" rows="4" required
                  placeholder="Describe the pest problem and any relevant details..."
                  value={formData.description} onChange={handleChange} />
              </div>
            </div>

            <div className="cu-form-actions">
              {editingId && (
                <Button variant="ghost" onClick={discardEdit} disabled={saving}>Discard changes</Button>
              )}
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : editingId ? "Save changes" : "Submit request"}
              </Button>
            </div>
          </form>
        )}
        </Card>
      ) : (
        <Card
          title={`${currentTab.label} requests`}
          actions={<Button variant="secondary" small onClick={reload}>Refresh</Button>}
        >
          {tabRequests.length > 0 && (
            <>
              <div className={filtersOpen ? "cu-filters cu-filters-open" : "cu-filters"}>
                <div className="field cu-filter-search">
                  <label htmlFor="request-search">Search</label>
                  <input id="request-search" type="search" name="search" value={filters.search}
                    onChange={changeFilter} placeholder="Service, pest, location or description" />
                </div>
                {/* Phones only: the drop-downs fold away behind this button */}
                <div className="cu-filter-toggle">
                  <Button variant="secondary" small onClick={() => setFiltersOpen(!filtersOpen)}>
                    {filtersOpen ? "Hide filters" : "Filters"}
                  </Button>
                </div>
                <div className="field cu-filter-extra">
                  <label htmlFor="filter-location">Location</label>
                  <select id="filter-location" name="locationId" value={filters.locationId} onChange={changeFilter}>
                    <option value="all">All locations</option>
                    {requestLocationIds.map((locationId) => (
                      <option key={locationId} value={locationId}>{getLocationName(locationId)}</option>
                    ))}
                  </select>
                </div>
                <div className="field cu-filter-extra">
                  <label htmlFor="filter-service">Service category</label>
                  <select id="filter-service" name="serviceCategoryId" value={filters.serviceCategoryId} onChange={changeFilter}>
                    <option value="all">All services</option>
                    {serviceCategories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field cu-filter-extra">
                  <label htmlFor="filter-pest">Pest type</label>
                  <select id="filter-pest" name="pestId" value={filters.pestId} onChange={changeFilter}>
                    <option value="all">All pests</option>
                    {pestCategories.map((pest) => (
                      <option key={pest.id} value={pest.id}>{pest.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field cu-filter-extra">
                  <label htmlFor="filter-priority">Priority</label>
                  <select id="filter-priority" name="priority" value={filters.priority} onChange={changeFilter}>
                    <option value="all">All priorities</option>
                    {priorityOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
                {/* Status only helps on tabs with more than one status (e.g. Active) */}
                {statusChoices.length > 1 && (
                  <div className="field cu-filter-extra">
                    <label htmlFor="filter-status">Status</label>
                    <select id="filter-status" name="status" value={filters.status} onChange={changeFilter}>
                      <option value="all">All statuses</option>
                      {statusChoices.map((status) => (
                        <option key={status} value={status}>{statusLabels[status]}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field cu-filter-extra">
                  <label htmlFor="filter-sort">Sort by</label>
                  <select id="filter-sort" name="sortBy" value={filters.sortBy} onChange={changeFilter}>
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="preferred">Preferred date (soonest)</option>
                    <option value="priority">Priority (high first)</option>
                  </select>
                </div>
              </div>
              <div className="cu-filter-summary">
                <span role="status">
                  Showing {shownRequests.length} of {tabRequests.length} request{tabRequests.length === 1 ? "" : "s"}
                </span>
                {filtering && (
                  <Button variant="ghost" small onClick={() => setFilters(noFilters)}>Clear filters</Button>
                )}
              </div>
            </>
          )}

          {tabRequests.length === 0 ? (
            <EmptyState message={`You have no ${currentTab.label.toLowerCase()} requests.`} />
          ) : shownRequests.length === 0 ? (
            <EmptyState message="No requests match your search or filters." />
          ) : (
            <div className="table-wrap">
              <table className="cu-table">
                <thead>
                  <tr>
                    <th>Submitted</th>
                    <th>Service</th>
                    <th>Location</th>
                    <th>Pest type(s)</th>
                    <th>Preferred date &amp; time</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {shownRequests.map((request) => (
                    <tr key={request.id}>
                      <td className="cu-nowrap">
                        {formatDay(request.createdAt)}
                        <br />
                        <span className="text-muted">{formatTime(request.createdAt)}</span>
                      </td>
                      <td>{getServiceLabel(request)}</td>
                      <td>
                        {getLocationName(request.locationId)}
                        {request.floorNumber && (
                          <>
                            <br />
                            <span className="text-muted">Floor {request.floorNumber}</span>
                          </>
                        )}
                      </td>
                      <td>{getPestLabels(request)}</td>
                      <td>
                        {formatDateRange(request)}
                        <br />
                        <span className="text-muted">{formatTimeRange(request)}</span>
                      </td>
                      <td>{getPriorityLabel(request.priority)}</td>
                      <td>
                        <StatusBadge status={request.status} label={getStatusLabel(request.status)} />
                      </td>
                      <td>
                        {/* Photos (if any), then Edit and Cancel. Cancelled requests
                            have no Edit/Cancel; for scheduled ones they show the pop-up. */}
                        <div className="cu-row-actions cu-row-actions-stacked">
                          {request.photoCount > 0 && (
                            <Button variant="ghost" small onClick={() => setViewingPhotosOf(request.id)}>
                              Photos ({request.photoCount})
                            </Button>
                          )}
                          {request.status !== "cancelled" && (
                            <>
                              <Button variant="secondary" small onClick={() => startEdit(request)}>Edit</Button>
                              <Button variant="ghost" small onClick={() => handleCancel(request)}>Cancel</Button>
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
      )}
    </div>
  );
}

export default ServiceRequests;
