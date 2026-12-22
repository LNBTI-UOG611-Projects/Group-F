// Owner: Yasasmi (Main Admin). Settings page: my account, password, and the company contact details.
// Calls the admin API (server/src/routes/adminSettings.routes.js):
//   GET   /api/admin/settings/company    current saved details
//   PATCH /api/admin/settings/company    { hotline, email, address }
// The three details are shown in the "Talk to us" section of the public home page.
// Password: we ask Firebase to email a reset link (same as "Forgot password?" on the login page),
// so the person never types a password here and the two-step login is not disturbed.
import { useEffect, useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../../config/firebase";
import { api } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import Input from "../../components/common/Input";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import { COMPANY } from "../public/homeContent";
import "./Settings.css";

const BASE = "/api/admin/settings/company";

function Settings() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();

  const [form, setForm] = useState({ hotline: "", email: "", address: "" });
  const [saved, setSaved] = useState(null); // what the server has
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [sending, setSending] = useState(false);
  const [resetError, setResetError] = useState("");

  // READ: the saved details. A field that was never saved starts as the text built into the home page.
  useEffect(() => {
    api.get(BASE)
      .then((data) => {
        setSaved(data);
        setForm({
          hotline: data.hotline ?? COMPANY.hotlineDisplay,
          email: data.email ?? COMPANY.email,
          address: data.address ?? COMPANY.address,
        });
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const change = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  // UPDATE: save the three details
  async function save(e) {
    e.preventDefault();
    setSaveError("");
    setSaving(true);
    try {
      const data = await api.patch(BASE, form);
      setSaved(data);
      setForm({ hotline: data.hotline, email: data.email, address: data.address });
      toast.success("Contact details saved. The home page now shows them.");
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Password: email a reset link to my own address (after our own confirmation pop-up)
  async function sendReset() {
    setResetError("");
    const ok = await confirm({
      title: "Send a password reset email?",
      message: `We will email a reset link to ${user.email}. Your current password keeps working until you choose a new one.`,
      confirmLabel: "Send email",
      tone: "primary",
    });
    if (!ok) return;
    setSending(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      toast.success("Reset email sent. Check your inbox.");
    } catch (err) {
      setResetError(err.code === "auth/too-many-requests"
        ? "Too many attempts. Please wait a few minutes and try again."
        : "Could not send the email. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="st-page">
      <Card>
        <h2>My account</h2>
        <dl className="st-list">
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Role</dt><dd>Main Admin</dd></div>
          <div><dt>Two-step login</dt><dd>On. A code is emailed to you every time you sign in with your password.</dd></div>
        </dl>
        <h3 className="st-sub">Password</h3>
        <p className="text-muted st-note">To change your password, we email you a link from Firebase. Open it and choose a new one.</p>
        <ErrorMessage message={resetError} />
        <Button variant="secondary" onClick={sendReset} disabled={sending}>
          {sending ? "Sending..." : "Email me a reset link"}
        </Button>
      </Card>

      <Card>
        <h2>Company contact details</h2>
        <p className="text-muted st-note">
          These three details appear in the "Talk to us" section of the public home page. Changes show at once.
        </p>
        <ErrorMessage message={loadError} />
        {loading ? <LoadingSpinner /> : !loadError && (
          <form className="st-form" onSubmit={save} noValidate>
            <Input id="st-hotline" label="Hotline" value={form.hotline} maxLength={20} onChange={change("hotline")} autoComplete="off" />
            <Input id="st-email" label="Company email" type="email" value={form.email} maxLength={120} onChange={change("email")} autoComplete="off" />
            <Input id="st-address" label="Office address" value={form.address} maxLength={200} onChange={change("address")} autoComplete="off" />
            <ErrorMessage message={saveError} />
            <div className="st-actions">
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save details"}</Button>
              {saved?.updatedAt && (
                <span className="text-muted st-note">
                  Last saved {new Date(saved.updatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

export default Settings;
