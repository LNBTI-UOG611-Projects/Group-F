// Owner: Yasasmi. The privacy policy: public, no sign-in needed (/privacy).
// The words are in privacyText.js. The contact details come from Settings (same as the home page).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../services/api";
import { COMPANY } from "./homeContent";
import { POLICY_DATE, SECTIONS } from "./privacyText";
import "./PrivacyPolicy.css";

export default function PrivacyPolicy() {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    document.title = "Privacy Policy | PCI Colombo";
    api.get("/api/settings/public").then(setSaved).catch(() => {});
  }, []);
  const contact = { email: saved?.email || COMPANY.email, hotline: saved?.hotline || COMPANY.hotlineDisplay, address: saved?.address || COMPANY.address };

  return (
    <div className="pp">
      <header className="pp-bar">
        <Link to="/" className="pp-brand" aria-label={`${COMPANY.shortName} home`}>
          <span className="pp-logo" aria-hidden="true">PCI</span>
          <span>{COMPANY.shortName}</span>
        </Link>
        <nav className="pp-nav" aria-label="Privacy">
          {user ? <Link to="/my-privacy">My privacy</Link> : <Link to="/login">Sign in</Link>}
        </nav>
      </header>

      <main className="pp-main">
        <h1>Privacy Policy</h1>
        <p className="pp-date">Last updated {POLICY_DATE}</p>
        <p className="pp-draft" role="note">
          This is a draft written for a university project. It describes what this system really does, but PCI Colombo should have it checked
          by a lawyer before the system is used with real customers. It is not legal advice.
        </p>

        {SECTIONS.map((section) => (
          <section key={section.title} className="pp-section">
            <h2>{section.title}</h2>
            {(section.body || []).map((text) => <p key={text}>{text}</p>)}
            {section.list && <ul>{section.list.map((item) => <li key={item}>{item}</li>)}</ul>}
            {section.after && <p>{section.after}</p>}
          </section>
        ))}

        <section className="pp-section">
          <h2>Contact us</h2>
          <p>
            {COMPANY.name}, {contact.address}. Hotline {contact.hotline}. Email <a href={`mailto:${contact.email}`}>{contact.email}</a>.
          </p>
        </section>
      </main>
    </div>
  );
}
