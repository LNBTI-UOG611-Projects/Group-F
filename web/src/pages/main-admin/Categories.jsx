// Owner: Yasasmi (Main Admin). Categories page: pest + service categories.
// Calls the admin API (INTERIM_PLAN §4):
//   GET   /api/admin/pest-categories          list
//   POST  /api/admin/pest-categories          create { name }
//   PATCH /api/admin/pest-categories/:id      rename { name }
//   PATCH /api/admin/pest-categories/:id/archive
//   PATCH /api/admin/pest-categories/:id/restore
// (the same four for /api/admin/service-categories, which also have a description)
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./Categories.css";

// The two category lists this page can show
const TYPES = {
  pest: { label: "Pest categories", path: "/api/admin/pest-categories", hasDescription: false },
  service: { label: "Service categories", path: "/api/admin/service-categories", hasDescription: true },
};

const EMPTY_FORM = { name: "", description: "" };

function Categories() {
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner
  const [type, setType] = useState("pest");        // which list is shown
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // The form is used for both "add" (editingId = null) and "rename" (editingId = an id)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const current = TYPES[type];

  // READ: load the list whenever the type changes
  useEffect(() => {
    let cancelled = false; // ignore the answer if the user switched lists meanwhile

    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await api.get(TYPES[type].path);
        if (!cancelled) setCategories(data);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [type]);

  function switchType(newType) {
    setType(newType);
    closeForm();
  }

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  function openEditForm(category) {
    setEditingId(category.id);
    setForm({ name: category.name, description: category.description || "" });
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  }

  // CREATE or UPDATE
  async function handleSave(event) {
    event.preventDefault();

    const name = form.name.trim();
    if (name.length < 2) {
      setFormError("Name must be at least 2 characters.");
      return;
    }

    const body = { name };
    if (current.hasDescription) body.description = form.description.trim();

    setSaving(true);
    setFormError("");
    try {
      if (editingId) {
        const updated = await api.patch(`${current.path}/${editingId}`, body);
        setCategories((list) => list.map((c) => (c.id === editingId ? updated : c)));
        toast.success(`Category renamed to "${updated.name}"`);
      } else {
        const created = await api.post(current.path, body);
        setCategories((list) =>
          [...list, created].sort((a, b) => a.name.localeCompare(b.name))
        );
        toast.success(`"${created.name}" added`);
      }
      closeForm();
    } catch (err) {
      setFormError(err.message); // e.g. "A category with this name already exists"
    } finally {
      setSaving(false);
    }
  }

  // ARCHIVE (we never delete)
  async function handleArchive(category) {
    const ok = await confirm({
      title: "Archive this category?",
      message: `"${category.name}" will no longer be shown to customers. You can restore it later.`,
      confirmLabel: "Archive",
      tone: "danger",
    });
    if (!ok) return;

    setError("");
    try {
      await api.patch(`${current.path}/${category.id}/archive`);
      setCategories((list) =>
        list.map((c) => (c.id === category.id ? { ...c, status: "archived" } : c))
      );
      toast.success(`"${category.name}" archived`);
    } catch (err) {
      setError(err.message);
    }
  }

  // RESTORE: make an archived category active again
  async function handleRestore(category) {
    setError("");
    try {
      await api.patch(`${current.path}/${category.id}/restore`);
      setCategories((list) =>
        list.map((c) => (c.id === category.id ? { ...c, status: "active" } : c))
      );
      toast.success(`"${category.name}" restored`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="categories-page">
      {/* Switch between the two lists */}
      <div className="categories-tabs" role="tablist">
        {Object.entries(TYPES).map(([key, t]) => (
          <Button
            key={key}
            variant={key === type ? "primary" : "secondary"}
            role="tab"
            aria-selected={key === type}
            onClick={() => switchType(key)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      <Card
        title={current.label}
        actions={!formOpen && <Button onClick={openAddForm}>Add category</Button>}
      >
        {formOpen && (
          <form className="categories-form" onSubmit={handleSave}>
            <h3>{editingId ? "Rename category" : "New category"}</h3>
            <Input
              id="category-name"
              label="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={type === "pest" ? "e.g. Spiders" : "e.g. Termite Proofing"}
              maxLength={60}
              autoFocus
            />
            {current.hasDescription && (
              <Input
                id="category-description"
                label="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                maxLength={300}
              />
            )}
            <ErrorMessage message={formError} />
            <div className="categories-form-actions">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </Button>
              <Button variant="ghost" onClick={closeForm} disabled={saving}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        <ErrorMessage message={error} />

        {loading ? (
          <LoadingSpinner />
        ) : categories.length === 0 ? (
          !error && <EmptyState
            message="No categories yet - add your first category."
            action={!formOpen && <Button variant="secondary" onClick={openAddForm}>Add category</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="categories-table">
              <thead>
                <tr>
                  <th>Name</th>
                  {current.hasDescription && <th>Description</th>}
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td className="categories-name">{category.name}</td>
                    {current.hasDescription && <td>{category.description || "-"}</td>}
                    <td><StatusBadge status={category.status} /></td>
                    <td>
                      {category.status === "active" ? (
                        <div className="categories-actions">
                          <Button variant="secondary" small onClick={() => openEditForm(category)}>
                            Rename
                          </Button>
                          <Button variant="ghost" small onClick={() => handleArchive(category)}>
                            Archive
                          </Button>
                        </div>
                      ) : (
                        <Button variant="ghost" small onClick={() => handleRestore(category)}>
                          Restore
                        </Button>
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

export default Categories;
