// "Continue with Google" button for the login and sign-up pages (supervisor request). Owner: Yasasmi.
// 1. Google window (Firebase), 2. our server: POST /api/auth/google (AuthContext.loginWithGoogle)
// Existing accounts go straight to their pages. A new person becomes a customer after one
// extra step: their phone number (Google does not give us one).
// onNeedsPhoneChange(true/false) lets the page hide its email form during that step.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ROLE_HOME } from "../../config/roles";
import "./GoogleSignIn.css";

// Firebase error codes -> words for the user
function googleErrorMessage(err) {
  switch (err.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return ""; // they closed the Google window themselves: no error needed
    case "auth/popup-blocked":
      return "Your browser blocked the Google window. Allow pop-ups for this site and try again.";
    case "auth/operation-not-allowed":
      return "Google sign-in is not turned on yet. Please use your email and password.";
    case "auth/unauthorized-domain":
      return "Google sign-in is not allowed on this web address.";
    case "auth/account-exists-with-different-credential":
      return "This email already has an account. Please sign in with your email and password.";
    case "auth/network-request-failed":
      return "No internet connection. Please check it and try again.";
    default:
      return err.message || "Could not sign in with Google. Please try again.";
  }
}

function GoogleSignIn({ onNeedsPhoneChange = () => {} }) {
  const { loginWithGoogle, completeGoogleSignUp, cancelGoogleSignUp } = useAuth();
  const navigate = useNavigate();

  const [pending, setPending] = useState(null); // { email, displayName } while asking for the phone
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const goHome = (profile) => navigate(ROLE_HOME[profile.role] || "/login", { replace: true });

  function showPhoneStep(details) {
    setPending(details);
    onNeedsPhoneChange(Boolean(details));
  }

  async function handleGoogle() {
    setError("");
    setBusy(true);
    try {
      const result = await loginWithGoogle();
      if (result.needsDetails) {
        showPhoneStep({ email: result.email, displayName: result.displayName });
      } else if (result.needsTwoFactor) {
        // Staff still owe their emailed code: the login page shows that step
        navigate("/login", { replace: true });
      } else {
        goHome(result.profile);
      }
    } catch (err) {
      setError(googleErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const cleaned = phone.replace(/[\s-]/g, "");
    if (!/^\+?[0-9]{9,12}$/.test(cleaned)) {
      setError("Please enter a valid phone number, e.g. 0771234567.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const profile = await completeGoogleSignUp(cleaned);
      goHome(profile);
    } catch (err) {
      setError(err.message || "Could not create the account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    await cancelGoogleSignUp();
    setPhone("");
    setError("");
    showPhoneStep(null);
  }

  // Step 2 (new customers only): ask for the phone number
  if (pending) {
    return (
      <form className="google-step" onSubmit={handleCreate} noValidate>
        <h3>One more step</h3>
        <p className="google-step-text">
          Hi {pending.displayName}! You are signing in as <strong>{pending.email}</strong>.
          Please add your phone number so we can contact you about your service.
        </p>
        <label htmlFor="google-phone">Phone Number</label>
        <input id="google-phone" type="tel" placeholder="e.g. 0771234567" value={phone}
          onChange={(e) => setPhone(e.target.value)} autoComplete="tel" autoFocus />
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="login-button" disabled={busy}>
          {busy ? "Creating account..." : "Create my account"}
        </button>
        <button type="button" className="google-cancel" onClick={handleCancel} disabled={busy}>
          Cancel
        </button>
      </form>
    );
  }

  // Step 1: the button
  return (
    <div className="google-signin">
      <div className="google-divider" aria-hidden="true"><span>or</span></div>
      <button type="button" className="google-button" onClick={handleGoogle} disabled={busy}>
        <span className="google-mark" aria-hidden="true">G</span>
        {busy ? "Opening Google..." : "Continue with Google"}
      </button>
      {error && <p className="login-error" role="alert">{error}</p>}
    </div>
  );
}

export default GoogleSignIn;
