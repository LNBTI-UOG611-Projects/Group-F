// Owner: Sunera. "Forgot password?" panel shown inside the login card.
// Firebase sends the reset email itself, so no server code is needed:
// the user clicks the link in the email, chooses a new password on
// Firebase's page, then signs in here with it.
import { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../../config/firebase";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ForgotPassword({ initialEmail = "", onBack }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setSent(true);
    } catch (err) {
      if (err.code === "auth/user-not-found") {
        // Same answer as success, so nobody can find out which emails have accounts
        setSent(true);
      } else if (err.code === "auth/too-many-requests") {
        setError("Too many attempts. Please wait a few minutes and try again.");
      } else if (err.code === "auth/invalid-email") {
        setError("Please enter a valid email address.");
      } else {
        setError("Could not send the email. Please check your connection and try again.");
      }
    } finally {
      setSending(false);
    }
  }

  // After sending: the same message whether the account exists or not
  if (sent) {
    return (
      <div>
        <h2>Check your email</h2>
        <p className="login-success" role="status">
          If an account exists for <strong>{email.trim()}</strong>, we have sent a link to
          reset your password. It may take a few minutes. Please check your spam folder too.
        </p>
        <button type="button" className="login-button" onClick={onBack}>
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2>Forgot your password?</h2>
      <p className="login-subtitle">
        Enter your account email and we will send you a link to choose a new password.
      </p>

      <label htmlFor="reset-email">Email Address</label>
      <input
        id="reset-email"
        type="email"
        placeholder="Enter your email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="username"
        autoFocus
        required
      />

      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="login-button" disabled={sending}>
        {sending ? "Sending..." : "Send reset link"}
      </button>

      <button type="button" className="forgot-link forgot-back" onClick={onBack}>
        ← Back to sign in
      </button>
    </form>
  );
}

export default ForgotPassword;
