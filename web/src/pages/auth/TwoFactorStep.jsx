// Owner: Yasasmi. Step 2 of the staff sign-in: the 6-digit code we emailed.
// Shown inside the login card while AuthContext.pendingTwoFactor is set
// (the person has typed the right password but has not entered the code yet).
// A correct code makes AuthContext set `user`, and the login page then sends the
// person to their own pages.
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { ROLE_LABELS } from "../../config/roles";

function TwoFactorStep() {
  const { pendingTwoFactor, twoFactorInfo, requestTwoFactorCode, verifyTwoFactorCode, logout } = useAuth();

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef(null);

  // Ticks every second so the "Send a new code" button can count down
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const sentAt = twoFactorInfo?.sentAt || 0;
  const waitSeconds = sentAt
    ? Math.max(0, Math.ceil((sentAt + (twoFactorInfo.resendAfterSeconds || 60) * 1000 - now) / 1000))
    : 0;

  async function handleSubmit(event) {
    event.preventDefault();
    const cleaned = code.replace(/\s/g, "");
    if (!/^[0-9]{6}$/.test(cleaned)) {
      setError("Please enter the 6-digit code from the email.");
      return;
    }

    setError("");
    setChecking(true);
    try {
      await verifyTwoFactorCode(cleaned);
      // Success: the login page notices the new user and opens their pages
    } catch (err) {
      setError(err.message || "Could not check the code. Please try again.");
      setCode("");
      inputRef.current?.focus();
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    setError("");
    setResending(true);
    setCode("");
    await requestTwoFactorCode();
    setResending(false);
    inputRef.current?.focus();
  }

  return (
    <div>
      <h2>Check your email</h2>
      <p className="login-subtitle">
        {ROLE_LABELS[pendingTwoFactor?.role] || "Staff"} accounts sign in with a second step.
      </p>

      {sentAt > 0 && !twoFactorInfo?.problem ? (
        <p className="login-success" role="status">
          We emailed a 6-digit code to <strong>{twoFactorInfo.sentTo}</strong>. It works for{" "}
          {twoFactorInfo.expiresInMinutes} minutes. Please check your spam folder too.
        </p>
      ) : (
        <p className="login-notice" role="status">
          {twoFactorInfo?.problem ||
            "Enter the code we emailed you, or press \"Send a new code\" to get one."}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="twofactor-code">6-digit code</label>
        <input
          id="twofactor-code"
          ref={inputRef}
          className="twofactor-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^0-9\s]/g, ""))}
        />

        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="login-button" disabled={checking}>
          {checking ? "Checking..." : "Verify and sign in"}
        </button>
      </form>

      <button
        type="button"
        className="forgot-link forgot-back"
        onClick={handleResend}
        disabled={resending || waitSeconds > 0}
      >
        {resending
          ? "Sending..."
          : waitSeconds > 0
            ? `Send a new code in ${waitSeconds}s`
            : "Send a new code"}
      </button>
      <button type="button" className="forgot-link forgot-back" onClick={logout}>
        Use a different account
      </button>
    </div>
  );
}

export default TwoFactorStep;
