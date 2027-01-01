// Owner: Yasasmi. Asks a CUSTOMER to accept the privacy policy the first time they sign in (and again when the
// policy changes). Staff are not asked here: they read the policy and use My privacy like everyone.
// If the server cannot be reached the person is NOT blocked: the question comes back on the next page load.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api, apiRequest } from "../../services/api";
import Button from "../common/Button";
import { useToast } from "../common/feedback";
import { POLICY_DATE } from "../../pages/public/privacyText";
import "./ConsentGate.css";

export default function ConsentGate() {
  const { user } = useAuth();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef(null);
  const isCustomer = user?.role === "customer";

  useEffect(() => {
    if (!isCustomer) return undefined;
    let alive = true;
    api.get("/api/privacy/consent").then((consent) => alive && setAsk(Boolean(consent.needsAccept))).catch(() => {});
    return () => { alive = false; };
  }, [isCustomer]);

  useEffect(() => { if (ask) button.current?.focus(); }, [ask]);

  async function accept() {
    setBusy(true);
    try {
      await apiRequest("/api/privacy/consent", { method: "PUT", body: { accept: true } });
      setAsk(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!ask) return null;
  return (
    <div className="dialog-overlay">
      <div className="dialog consent-dialog" role="dialog" aria-modal="true" aria-labelledby="consent-title" aria-describedby="consent-text">
        <h2 id="consent-title" className="dialog-title">Your privacy</h2>
        <p id="consent-text" className="dialog-message">
          To use PCI Colombo you need to read and accept our privacy policy (dated {POLICY_DATE}). It explains what we keep about you, why, who sees it,
          and how you can download your data or ask us to correct or delete it.
        </p>
        <p className="consent-link"><Link to="/privacy" target="_blank" rel="noreferrer">Read the privacy policy</Link> (opens a new tab)</p>
        <div className="dialog-actions">
          <Button ref={button} onClick={accept} disabled={busy}>I have read it and I accept</Button>
        </div>
      </div>
    </div>
  );
}
