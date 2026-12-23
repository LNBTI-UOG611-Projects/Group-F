// Owner: Yasasmi (Main Admin). Users page.
// Calls the admin API:
//   GET   /api/admin/users               list
//   POST  /api/admin/users               create a Sub Admin or Employee { role, displayName, email, contactNumber, password }
//   PATCH /api/admin/users/:uid/archive
//   PATCH /api/admin/users/:uid/restore
// Customers create their own accounts on the sign-up page.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { ROLE_LABELS } from "../../config/roles";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Input from "../../components/common/Input";
import StatusBadge from "../../components/common/StatusBadge";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./Users.css";

// Role filter buttons ("" = everyone)
const FILTERS = [
  { value: "", label: "All" },
  { value: "customer", label: "Customers" },
  { value: "sub_admin", label: "Sub Admins" },
  { value: "employee", label: "Employees" },
  { value: "main_admin", label: "Main Admins" },
];

const EMPTY_FORM = { role: "employee", displayName: "", email: "", contactNumber: "", password: "" };

function Users() {
  const { user: me } = useAuth(); // the logged-in admin (can't archive themselves)
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner

  const [users, setUsers] = useState([]);
  // The dashboard cards open this page as /main-admin/users?role=customer (or employee)
  const [searchParams] = useSearchParams();
  const roleFromAddress = searchParams.get("role");
  const [filter, setFilter] = useState(FILTERS.some((f) => f.value && f.value === roleFromAddress) ? roleFromAddress : "");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // READ: load everyone once; filtering happens in the browser
  useEffect(() => {
    api.get("/api/admin/users")
      .then(setUsers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = filter ? users.filter((u) => u.role === filter) : users;
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  function openForm() {
    setForm(EMPTY_FORM);
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  // CREATE: a staff account
  async function handleCreate(event) {
    event.preventDefault();
    if (form.displayName.trim().length < 2) return setFormError("Please enter the full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setFormError("Please enter a valid email address.");
    if (form.password.length < 8) return setFormError("Temporary password must be at least 8 characters.");

    setSaving(true);
    setFormError("");
    try {
      const created = await api.post("/api/admin/users", { ...form, email: form.email.trim() });
      setUsers((list) => [...list, created].sort((a, b) => a.displayName.localeCompare(b.displayName)));
      setFormOpen(false);
      setNotice(`${ROLE_LABELS[created.role]} account created for ${created.email}. Give them the temporary password privately.`);
      toast.success(`${ROLE_LABELS[created.role]} account created`);
    } catch (err) {
      setFormError(err.message); // e.g. "An account with this email already exists"
    } finally {
      setSaving(false);
    }
  }

  // ARCHIVE or RESTORE
  async function changeStatus(target, action) {
    const archiving = action === "archive";
    const ok = await confirm({
      title: archiving ? "Archive this user?" : "Restore this user?",
      message: archiving
        ? `${target.displayName} (${target.email}) will no longer be able to log in. You can restore them later.`
        : `${target.displayName} (${target.email}) will be able to log in again.`,
      confirmLabel: archiving ? "Archive" : "Restore",
      tone: archiving ? "danger" : "primary",
    });
    if (!ok) return;

    setError("");
    setNotice("");
    try {
      const result = await api.patch(`/api/admin/users/${target.uid}/${action}`);
      setUsers((list) => list.map((u) => (u.uid === target.uid ? { ...u, status: result.status } : u)));
      toast.success(`${target.displayName} ${archiving ? "archived" : "restored"}`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Card title="Users" actions={!formOpen && <Button onClick={openForm}>Add staff</Button>}>
      {notice && <p className="users-notice">{notice}</p>}

      {formOpen && (
        <form className="users-form" onSubmit={handleCreate}>
          <h3>New staff account</h3>
          <div className="users-form-grid">
            <div className="field">
              <label htmlFor="user-role">Role</label>
              <select id="user-role" value={form.role} onChange={update("role")}>
                <option value="employee">Employee</option>
                <option value="sub_admin">Sub Admin</option>
              </select>
            </div>
            <Input id="user-name" label="Full name" value={form.displayName} onChange={update("displayName")} maxLength={80} autoFocus />
            <Input id="user-email" label="Email" type="email" value={form.email} onChange={update("email")} />
            <Input id="user-phone" label="Phone (optional)" type="tel" value={form.contactNumber} onChange={update("contactNumber")} placeholder="e.g. 0771234567" />
            <Input id="user-password" label="Temporary password" type="text" value={form.password} onChange={update("password")} placeholder="At least 8 characters" />
          </div>
          <p className="text-muted">Customers create their own accounts on the sign-up page.</p>
          <ErrorMessage message={formError} />
          <div className="users-form-actions">
            <Button type="submit" disabled={saving}>{saving ? "Creating..." : "Create account"}</Button>
            <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
          </div>
        </form>
      )}

      <div className="users-filters" role="tablist">
        {FILTERS.map((f) => (
          <Button key={f.label} small variant={f.value === filter ? "primary" : "secondary"}
            role="tab" aria-selected={f.value === filter} onClick={() => setFilter(f.value)}>
            {f.label} ({f.value ? users.filter((u) => u.role === f.value).length : users.length})
          </Button>
        ))}
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : shown.length === 0 ? (
        !error && <EmptyState message="No users in this group yet. Customers appear here after they sign up. Use Add staff to create a Sub Admin or employee account." />
      ) : (
        <div className="table-wrap">
          <table className="users-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Phone / Code</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.uid}>
                  <td>
                    <span className="users-name">{u.displayName || "-"}</span>
                    <span className="text-muted users-email">{u.email}</span>
                  </td>
                  <td>{ROLE_LABELS[u.role] || u.role}</td>
                  <td>{u.employeeCode || u.contactNumber || "-"}</td>
                  <td><StatusBadge status={u.status} /></td>
                  <td>
                    {u.uid === me?.uid ? (
                      <span className="text-muted">You</span>
                    ) : u.status === "active" ? (
                      <Button variant="ghost" small onClick={() => changeStatus(u, "archive")}>Archive</Button>
                    ) : (
                      <Button variant="ghost" small onClick={() => changeStatus(u, "restore")}>Restore</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default Users;
