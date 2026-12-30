import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ROLE_HOME } from "../../config/roles";
import { api } from "../../services/api";
import GoogleSignIn from "./GoogleSignIn";
import AuthShell from "./AuthShell";

const EMPTY = { displayName: "", email: "", contactNumber: "", password: "", confirmPassword: "" };

// Customer sign-up page (/register).
// 1. POST /api/auth/register creates the account (always as a customer)
// 2. then we log in with the same email and password
// 3. and go to the customer pages
function Register() {
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleNeedsPhone, setGoogleNeedsPhone] = useState(false); // new Google customer: phone step

  // Already logged in? Go straight to your own pages.
  if (!authLoading && user) {
    return <Navigate to={ROLE_HOME[user.role] || "/login"} replace />;
  }

  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  // Quick checks in the browser; the server checks everything again
  function validate() {
    if (form.displayName.trim().length < 2) return "Please enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return "Please enter a valid email address.";
    if (!/^\+?[0-9]{9,12}$/.test(form.contactNumber.replace(/[\s-]/g, ""))) {
      return "Please enter a valid phone number, e.g. 0771234567.";
    }
    if (form.password.length < 8) return "Password must be at least 8 characters.";
    if (form.password !== form.confirmPassword) return "The two passwords do not match.";
    return "";
  }

  const handleRegister = async (event) => {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setError("");
    setLoading(true);
    try {
      await api.post("/api/auth/register", {
        displayName: form.displayName.trim(),
        email: form.email.trim(),
        contactNumber: form.contactNumber,
        password: form.password,
      });

      // Account created: log in with it and open the customer pages
      const profile = await login(form.email.trim(), form.password);
      navigate(ROLE_HOME[profile.role] || "/login", { replace: true });
    } catch (err) {
      setError(err.message || "Could not create the account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <h2>Create an account</h2>
      <p className="login-subtitle">Sign up to request and track pest control services</p>

      {/* Hidden while a new Google customer adds their phone number */}
      {!googleNeedsPhone && (
        <form onSubmit={handleRegister} noValidate>
          <div className="auth-row auth-field">
            <div>
              <label htmlFor="displayName">Full name</label>
              <input id="displayName" placeholder="Your full name" value={form.displayName}
                onChange={update("displayName")} autoComplete="name" maxLength={80} />
            </div>
            <div>
              <label htmlFor="contactNumber">Phone number</label>
              <input id="contactNumber" type="tel" placeholder="e.g. 0771234567" value={form.contactNumber}
                onChange={update("contactNumber")} autoComplete="tel" />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="reg-email">Email address</label>
            <input id="reg-email" type="email" placeholder="Enter your email" value={form.email}
              onChange={update("email")} autoComplete="email" />
          </div>

          <div className="auth-row auth-field">
            <div>
              <label htmlFor="reg-password">Password</label>
              <div className="password-container">
                <input id="reg-password" type={showPassword ? "text" : "password"} placeholder="8+ characters"
                  value={form.password} onChange={update("password")} autoComplete="new-password" />
                <button type="button" className="toggle-password" onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}>
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="confirmPassword">Confirm password</label>
              <input id="confirmPassword" type={showPassword ? "text" : "password"} placeholder="Type it again"
                value={form.confirmPassword} onChange={update("confirmPassword")} autoComplete="new-password" />
            </div>
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>
      )}

      <GoogleSignIn onNeedsPhoneChange={setGoogleNeedsPhone} />

      {!googleNeedsPhone && (
        <p className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      )}
      <p className="register-consent">
        By creating an account you agree to our <Link to="/privacy" target="_blank" rel="noreferrer">Privacy Policy</Link>.
      </p>
      <p className="register-note">
        Sign-up is for customers. Staff accounts are created by PCI Colombo.
      </p>
    </AuthShell>
  );
}

export default Register;
