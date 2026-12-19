import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ROLE_HOME } from "../../config/roles";
import GoogleSignIn from "./GoogleSignIn";
import ForgotPassword from "./ForgotPassword";
import TwoFactorStep from "./TwoFactorStep";
import "./Login.css";
import "./Register.css"; // shared "auth-switch" link style

function Login() {
  const { user, loading: authLoading, login, pendingTwoFactor } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleNeedsPhone, setGoogleNeedsPhone] = useState(false); // new Google customer: phone step
  const [showForgot, setShowForgot] = useState(false); // true = show the "Forgot password?" panel

  // Already logged in? Go straight to your own pages.
  if (!authLoading && user) {
    return <Navigate to={ROLE_HOME[user.role] || "/login"} replace />;
  }

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      // 1. Firebase checks the password, 2. our server checks the role
      const profile = await login(email.trim(), password);

      // Staff still have to enter the code we emailed: this page now shows that step
      if (profile.needsTwoFactor) {
        setPassword("");
        return;
      }

      // 3. Send each role to its own pages
      const home = ROLE_HOME[profile.role];
      if (!home) {
        throw new Error("Your account has no valid role. Contact the admin.");
      }
      navigate(home, { replace: true });
    } catch (err) {
      if (
        err.code === "auth/invalid-credential" ||
        err.code === "auth/user-not-found" ||
        err.code === "auth/wrong-password"
      ) {
        setError("Invalid email or password.");
      } else if (err.code === "auth/too-many-requests") {
        setError("Too many attempts. Please wait a few minutes and try again.");
      } else {
        setError(err.message || "Login failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <Link to="/" className="auth-back">← Back to home</Link>

        {/* The logo also goes back to the home page */}
        <Link to="/" className="login-brand" aria-label="PCI Colombo home page">
          <div className="brand-symbol">PCI</div>
          <h1>PCI Colombo</h1>
          <p>Pest Control Service Management System</p>
        </Link>

        {/* Staff who typed the right password: step 2, the emailed code */}
        {pendingTwoFactor ? (
          <TwoFactorStep />
        ) : /* "Forgot password?" replaces the sign-in form until the user goes back */
        showForgot ? (
          <ForgotPassword initialEmail={email} onBack={() => setShowForgot(false)} />
        ) : (
        <>
        <h2>Welcome Back</h2>
        <p className="login-subtitle">Sign in to access your dashboard</p>

        {/* Hidden while a new Google customer adds their phone number */}
        {!googleNeedsPhone && (
        <form onSubmit={handleLogin} noValidate>
          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />

          <label htmlFor="password">Password</label>
          <div className="password-container">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="toggle-password"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <button type="button" className="forgot-link" onClick={() => setShowForgot(true)}>
            Forgot password?
          </button>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="login-button" disabled={loading}>
            {loading ? "Signing In..." : "Sign In"}
          </button>
        </form>
        )}

        <GoogleSignIn onNeedsPhoneChange={setGoogleNeedsPhone} />

        {!googleNeedsPhone && (
          <p className="auth-switch">
            New customer? <Link to="/register">Create an account</Link>
          </p>
        )}
        </>
        )}

        <p className="login-footer">© 2026 PCI Colombo. All rights reserved.</p>
      </div>
    </div>
  );
}

export default Login;