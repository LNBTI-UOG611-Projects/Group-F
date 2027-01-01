// Owner: Yasasmi. The public home page (/) that visitors see before they sign in.
// All company text comes from homeContent.js (taken from PCI Colombo's Business Profile).
// Visitors learn about the company, then create an account to request a service.
// Animations (homeEffects.js) are small and are switched off for "reduce motion" devices.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ROLE_HOME } from "../../config/roles";
import { api } from "../../services/api";
import { COMPANY, SERVICES, MORE_SERVICES, PESTS, HOW_IT_WORKS, CUSTOMERS } from "./homeContent";
import { useActiveSection, useReveal, useScrolled } from "./homeEffects";
import CountUp from "./CountUp";
import outdoorPhoto from "../../assets/home/treatment-outdoor.jpg";
import inspectionPhoto from "../../assets/home/inspection-kitchen.jpg";
import foggingPhoto from "../../assets/home/fogging-warehouse.jpg";
import HomeChemicals from "./HomeChemicals";
import HomeReviews from "./HomeReviews";
import "./HomePage.css";

const SINCE = 1970;

// Menu links, in the order the sections appear on the page
const NAV = [
  { id: "pests", label: "Pest guide" },
  { id: "services", label: "Services" },
  { id: "how", label: "How it works" },
  { id: "chemicals", label: "Approved chemicals" },
  { id: "reviews", label: "Reviews" },
  { id: "contact", label: "Contact" },
];
const SECTION_IDS = NAV.map((n) => n.id);

// Simple line icons for the four services (drawn here, no icon library needed)
const ICONS = {
  "Pest control": <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3zM9 12l2 2 4-4" />,
  Fumigation: <path d="M7 18a4 4 0 010-8 5 5 0 019.6-1A4.5 4.5 0 0117 18H7zM9 21h.01M13 21h.01M17 21h.01" />,
  Disinfection: <path d="M12 3s6 6.2 6 10.5a6 6 0 01-12 0C6 9.2 12 3 12 3zM9.5 14a2.5 2.5 0 002.5 2.5" />,
  "Facility maintenance": <path d="M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18" />,
};

const CONTACT_ICONS = {
  Hotline: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />,
  Email: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  Office: <path d="M12 21s7-6.2 7-11a7 7 0 00-14 0c0 4.8 7 11 7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />,
  Website: <path d="M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9S14.5 18.5 12 21c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z" />,
};

function Icon({ children }) {
  return (
    <svg className="home-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function HomePage() {
  const { user } = useAuth();
  const [pestId, setPestId] = useState(PESTS[0].id);
  const [stepIndex, setStepIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const pest = PESTS.find((p) => p.id === pestId);
  const step = pest.steps[stepIndex];
  const years = new Date().getFullYear() - SINCE;

  const scrolled = useScrolled(24);
  const showTop = useScrolled(700);
  const active = useActiveSection(SECTION_IDS);

  // One ref per block that fades in when it scrolls into view
  const quickRef = useReveal();
  const servicesRef = useReveal();
  const aboutRef = useReveal();
  const howRef = useReveal(0.25);
  const customersRef = useReveal();
  const contactRef = useReveal();

  // Contact details the Main Admin may have changed in Settings. Until they load (or if the
  // server is off), the text built into homeContent.js is shown.
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    api.get("/api/settings/public").then(setSaved).catch(() => {});
  }, []);
  const contact = { ...COMPANY };
  if (saved?.hotline) {
    const digits = saved.hotline.replace(/[\s-]/g, "");
    contact.hotlineDisplay = saved.hotline;
    contact.hotlineLink = `tel:${digits.startsWith("0") ? `+94${digits.slice(1)}` : digits}`;
  }
  if (saved?.email) contact.email = saved.email;
  if (saved?.address) {
    contact.address = saved.address;
    contact.mapLink = `https://www.openstreetmap.org/search?query=${encodeURIComponent(saved.address)}`;
  }

  // Logged in: buttons go to your own pages. Customers go straight to their requests.
  const dashboard = user ? ROLE_HOME[user.role] || "/login" : null;
  const requestLink = !user ? "/register" : user.role === "customer" ? "/customer/service-requests" : dashboard;

  // Escape closes the phone menu
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function choosePest(id) {
    setPestId(id);
    setStepIndex(0); // a new pest starts at its first step
  }

  // Arrow keys move between the pest tabs (keyboard users)
  function handleTabKey(event, index) {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = PESTS[(index + move + PESTS.length) % PESTS.length];
    choosePest(next.id);
    document.getElementById(`pest-tab-${next.id}`)?.focus();
  }

  return (
    <div className="home">
      <a className="home-skip" href="#main">Skip to content</a>

      {/* ---------- Top bar ---------- */}
      <header className={`home-header${scrolled ? " is-scrolled" : ""}`}>
        <div className="home-wrap home-header-inner">
          <a href="#top" className="home-brand" aria-label={`${COMPANY.shortName} home`}>
            <span className="home-brand-mark">PCI</span>
            <span className="home-brand-name">PCI Colombo</span>
          </a>
          <nav className="home-nav" aria-label="Sections">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`} className={active === n.id ? "is-active" : ""} aria-current={active === n.id ? "location" : undefined}>
                {n.label}
              </a>
            ))}
          </nav>
          <div className="home-header-actions">
            {user ? (
              <Link className="home-btn home-btn-solid" to={dashboard}>Open my dashboard</Link>
            ) : (
              <>
                <Link className="home-btn home-btn-quiet" to="/login">Sign in</Link>
                <Link className="home-btn home-btn-solid" to="/register">Create account</Link>
              </>
            )}
            <button
              type="button"
              className="home-menu-btn"
              aria-expanded={menuOpen}
              aria-controls="home-mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="home-menu-bars" aria-hidden="true" />
            </button>
          </div>
        </div>
        <nav id="home-mobile-menu" className={`home-mobile-menu${menuOpen ? " is-open" : ""}`} aria-label="Sections (menu)" hidden={!menuOpen}>
          <div className="home-wrap">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`} onClick={() => setMenuOpen(false)} className={active === n.id ? "is-active" : ""}>
                {n.label}
              </a>
            ))}
          </div>
        </nav>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="home-hero" id="top">
          <div className="home-wrap home-hero-grid">
            <div className="home-hero-text">
              <h1 className="home-rise" style={{ "--d": "0ms" }}>Pest control and facility care you can trust.</h1>
              <p className="home-lead home-rise" style={{ "--d": "120ms" }}>
                From family homes to banks, cinemas and hospitals, {COMPANY.shortName} keeps buildings free
                of pests and safe for the people inside them.
              </p>
              <div className="home-hero-actions home-rise" style={{ "--d": "240ms" }}>
                <Link className="home-btn home-btn-solid home-btn-big" to={requestLink}>Request an inspection</Link>
                <a className="home-btn home-btn-outline home-btn-big" href={COMPANY.hotlineLink}>
                  Call {COMPANY.hotlineDisplay}
                </a>
              </div>
              <dl className="home-facts home-rise" style={{ "--d": "360ms" }}>
                <div><dt><CountUp to={years} suffix=" years" /></dt><dd>of experience</dd></div>
                <div><dt><CountUp to={4} /></dt><dd>core services</dd></div>
                <div><dt>ISO 9001</dt><dd>certified</dd></div>
              </dl>
            </div>
            <div className="home-hero-photos home-rise" style={{ "--d": "200ms" }}>
              <img className="home-photo home-photo-a" src={outdoorPhoto} alt="PCI technician treating the base of a house" />
              <img className="home-photo home-photo-b" src={inspectionPhoto} alt="PCI technician inspecting a kitchen with a torch" />
            </div>
          </div>
        </section>

        {/* ---------- Three ways to start ---------- */}
        <section className="home-quick" aria-label="Where would you like to start?">
          <div className="home-wrap">
            <ul className="home-quick-list reveal" ref={quickRef}>
              <li>
                <a href="#pests" className="home-quick-card">
                  <strong>Spotted a pest?</strong>
                  <span>See what to do, step by step.</span>
                  <em>Open the pest guide</em>
                </a>
              </li>
              <li>
                <Link to={requestLink} className="home-quick-card">
                  <strong>Need it checked?</strong>
                  <span>Our team inspects and explains the treatment first.</span>
                  <em>Request an inspection</em>
                </Link>
              </li>
              <li>
                <a href="#chemicals" className="home-quick-card">
                  <strong>Worried about safety?</strong>
                  <span>See the chemicals we are approved to use.</span>
                  <em>View approved chemicals</em>
                </a>
              </li>
            </ul>
          </div>
        </section>

        {/* ---------- Which pest is it? (interactive guide) ---------- */}
        <section className="home-pests" id="pests" aria-labelledby="pests-title">
          <div className="home-wrap">
            <h2 id="pests-title">Which pest is it?</h2>
            <p className="home-section-intro">
              Pick a pest, then step through what our team does, from PCI Colombo's own treatment guidelines.
            </p>

            <div className="home-pest-tabs" role="tablist" aria-label="Pests">
              {PESTS.map((p, index) => (
                <button
                  key={p.id}
                  id={`pest-tab-${p.id}`}
                  type="button"
                  role="tab"
                  aria-selected={p.id === pestId}
                  aria-controls="pest-panel"
                  tabIndex={p.id === pestId ? 0 : -1}
                  className="home-pest-tab"
                  onClick={() => choosePest(p.id)}
                  onKeyDown={(e) => handleTabKey(e, index)}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div id="pest-panel" role="tabpanel" aria-labelledby={`pest-tab-${pest.id}`} className="home-pest-panel">
              <ol className="home-step-list" aria-label={`Steps for ${pest.name.toLowerCase()}`}>
                {pest.steps.map((s, i) => (
                  <li key={s.title}>
                    <button
                      type="button"
                      className={`home-step-btn${i === stepIndex ? " is-current" : ""}${i < stepIndex ? " is-done" : ""}`}
                      aria-current={i === stepIndex ? "step" : undefined}
                      onClick={() => setStepIndex(i)}
                    >
                      <span className="home-step-num" aria-hidden="true">{i + 1}</span>
                      <span>{s.title}</span>
                    </button>
                  </li>
                ))}
              </ol>

              <div className="home-step-detail" key={`${pest.id}-${stepIndex}`} aria-live="polite">
                <h3>{step.title}</h3>
                <ul>{step.points.map((point) => <li key={point}>{point}</li>)}</ul>
                <div className="home-step-nav">
                  <button type="button" className="home-btn home-btn-ghost" onClick={() => setStepIndex((i) => i - 1)} disabled={stepIndex === 0}>
                    Previous
                  </button>
                  <button type="button" className="home-btn home-btn-ghost" onClick={() => setStepIndex((i) => i + 1)} disabled={stepIndex === pest.steps.length - 1}>
                    Next step
                  </button>
                </div>
              </div>
            </div>

            <div className="home-pest-footer">
              <p className="home-pest-safety"><strong>Safety:</strong> {pest.safety}</p>
              <Link className="home-btn home-btn-gold" to={requestLink}>
                Book an inspection for {pest.name.toLowerCase()}
              </Link>
            </div>
          </div>
        </section>

        {/* ---------- Services ---------- */}
        <section className="home-services" id="services" aria-labelledby="services-title">
          <div className="home-wrap">
            <h2 id="services-title">What we do</h2>
            <p className="home-section-intro">Four core services, one team, and the same safety checks every time.</p>
            <ul className="home-service-grid reveal" ref={servicesRef}>
              {SERVICES.map((service, i) => (
                <li key={service.name} className="home-service-card" style={{ "--i": i }}>
                  <span className="home-service-icon"><Icon>{ICONS[service.name]}</Icon></span>
                  <h3>{service.name}</h3>
                  <p>{service.text}</p>
                </li>
              ))}
            </ul>
            <p className="home-more">
              We also offer {MORE_SERVICES.join(" and ").toLowerCase()} for businesses.
            </p>

            <div className="home-about reveal" ref={aboutRef}>
              <div className="home-about-text">
                <h3>Serving Colombo since {SINCE}</h3>
                <p>
                  Founded as Pioneering Consolidated Industries, the company was renamed
                  {" "}{COMPANY.name} in 2023.
                </p>
                <blockquote className="home-vision">
                  <p>{COMPANY.vision}</p>
                  <footer>Our vision</footer>
                </blockquote>
                <p className="home-mission"><strong>Our mission:</strong> {COMPANY.mission}</p>
              </div>
              <img className="home-photo home-about-photo" src={foggingPhoto} alt="PCI team fogging a warehouse" loading="lazy" />
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section className="home-how" id="how" aria-labelledby="how-title">
          <div className="home-wrap">
            <h2 id="how-title">How it works</h2>
            <p className="home-section-intro">Five steps from your first request to a finished treatment. You are in control throughout.</p>
            <ol className="home-how-steps reveal" ref={howRef}>
              {HOW_IT_WORKS.map((s, i) => (
                <li key={s.title} style={{ "--i": i }}>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
            <Link className="home-btn home-btn-solid home-btn-big" to={requestLink}>
              {user ? "Go to my pages" : "Create your account"}
            </Link>
          </div>
        </section>

        {/* ---------- Approved chemicals (public list) ---------- */}
        <HomeChemicals />

        {/* ---------- Customer reviews (only ones the Main Admin published) ---------- */}
        <HomeReviews />

        {/* ---------- Customers ---------- */}
        <section className="home-customers" aria-labelledby="customers-title">
          <div className="home-wrap">
            <h2 id="customers-title">Trusted by</h2>
            <ul className="home-customer-list reveal" ref={customersRef}>
              {CUSTOMERS.map((name, i) => <li key={name} style={{ "--i": i }}>{name}</li>)}
            </ul>
          </div>
        </section>

        {/* ---------- Contact ---------- */}
        <section className="home-contact" id="contact" aria-labelledby="contact-title">
          <div className="home-wrap home-contact-grid reveal" ref={contactRef}>
            <div className="home-contact-text">
              <h2 id="contact-title">Talk to us</h2>
              <p>Call the hotline, send an email, or create an account to request a service online.</p>
              <Link className="home-btn home-btn-gold home-btn-big" to={requestLink}>Request an inspection</Link>
            </div>
            <ul className="home-contact-list">
              <li>
                <a href={contact.hotlineLink} className="home-contact-card">
                  <span className="home-contact-icon"><Icon>{CONTACT_ICONS.Hotline}</Icon></span>
                  <span><small>Hotline</small>{contact.hotlineDisplay}</span>
                </a>
              </li>
              <li>
                <a href={`mailto:${contact.email}`} className="home-contact-card">
                  <span className="home-contact-icon"><Icon>{CONTACT_ICONS.Email}</Icon></span>
                  <span><small>Email</small>{contact.email}</span>
                </a>
              </li>
              <li>
                <a href={contact.mapLink} target="_blank" rel="noreferrer" className="home-contact-card">
                  <span className="home-contact-icon"><Icon>{CONTACT_ICONS.Office}</Icon></span>
                  <span><small>Office (open in map)</small>{contact.address}</span>
                </a>
              </li>
              <li>
                <a href={COMPANY.websiteLink} target="_blank" rel="noreferrer" className="home-contact-card">
                  <span className="home-contact-icon"><Icon>{CONTACT_ICONS.Website}</Icon></span>
                  <span><small>Website</small>{COMPANY.website}</span>
                </a>
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-wrap home-footer-inner">
          <p>© {new Date().getFullYear()} {COMPANY.name}. Pest control professionals, protecting your property and health.</p>
          <p>
            <Link to="/privacy">Privacy policy</Link> · <Link to="/login">Staff sign in</Link>
          </p>
        </div>
      </footer>

      <a href="#top" className={`home-top${showTop ? " is-shown" : ""}`} aria-label="Back to top" tabIndex={showTop ? 0 : -1}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      </a>
    </div>
  );
}

export default HomePage;
