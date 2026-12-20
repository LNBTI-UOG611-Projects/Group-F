// Owner: Yasasmi. The public home page (/) that visitors see before they sign in.
// All company text comes from homeContent.js (taken from PCI Colombo's Business Profile).
// Visitors learn about the company, then create an account to request a service.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { ROLE_HOME } from "../../config/roles";
import { api } from "../../services/api";
import { COMPANY, SERVICES, MORE_SERVICES, PESTS, HOW_IT_WORKS, CUSTOMERS } from "./homeContent";
import outdoorPhoto from "../../assets/home/treatment-outdoor.jpg";
import indoorPhoto from "../../assets/home/treatment-indoor.jpg";
import foggingPhoto from "../../assets/home/fogging-warehouse.jpg";
import inspectionPhoto from "../../assets/home/inspection-kitchen.jpg";
import HomeChemicals from "./HomeChemicals";
import HomeReviews from "./HomeReviews";
import "./HomePage.css";

const SINCE = 1970;

function HomePage() {
  const { user } = useAuth();
  const [pestId, setPestId] = useState(PESTS[0].id);
  const pest = PESTS.find((p) => p.id === pestId);
  const years = new Date().getFullYear() - SINCE;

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

  // Arrow keys move between the pest tabs (keyboard users)
  function handleTabKey(event, index) {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = PESTS[(index + move + PESTS.length) % PESTS.length];
    setPestId(next.id);
    document.getElementById(`pest-tab-${next.id}`)?.focus();
  }

  return (
    <div className="home">
      <a className="home-skip" href="#main">Skip to content</a>

      {/* ---------- Top bar ---------- */}
      <header className="home-header">
        <div className="home-wrap home-header-inner">
          <a href="#top" className="home-brand" aria-label={`${COMPANY.shortName} home`}>
            <span className="home-brand-mark">PCI</span>
            <span className="home-brand-name">PCI Colombo</span>
          </a>
          <nav className="home-nav" aria-label="Sections">
            <a href="#pests">Pest guide</a>
            <a href="#services">Services</a>
            <a href="#chemicals">Approved chemicals</a>
            <a href="#how">How it works</a>
            <a href="#reviews">Reviews</a>
            <a href="#contact">Contact</a>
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
          </div>
        </div>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="home-hero" id="top">
          <div className="home-wrap home-hero-grid">
            <div className="home-hero-text">
              <h1>Pest control and facility care you can trust.</h1>
              <p className="home-lead">
                From family homes to banks, cinemas and hospitals, {COMPANY.shortName} keeps buildings free
                of pests and safe for the people inside them.
              </p>
              <div className="home-hero-actions">
                <Link className="home-btn home-btn-solid home-btn-big" to={requestLink}>Request an inspection</Link>
                <a className="home-btn home-btn-outline home-btn-big" href={COMPANY.hotlineLink}>
                  Call {COMPANY.hotlineDisplay}
                </a>
              </div>
              <dl className="home-facts">
                <div><dt>{years} years</dt><dd>of experience</dd></div>
                <div><dt>4</dt><dd>core services</dd></div>
                <div><dt>ISO 9001</dt><dd>certified</dd></div>
              </dl>
            </div>
            <div className="home-hero-photos">
              <img className="home-photo home-photo-a" src={outdoorPhoto} alt="PCI technician treating the base of a house" />
              <img className="home-photo home-photo-b" src={inspectionPhoto} alt="PCI technician inspecting a kitchen with a torch" />
            </div>
          </div>
        </section>

        {/* ---------- Which pest is it? (interactive guide) ---------- */}
        <section className="home-pests" id="pests" aria-labelledby="pests-title">
          <div className="home-wrap">
            <h2 id="pests-title">Which pest is it?</h2>
            <p className="home-pests-intro">
              Choose a pest to see the steps our team follows, from PCI Colombo's own treatment guidelines.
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
                  onClick={() => setPestId(p.id)}
                  onKeyDown={(e) => handleTabKey(e, index)}
                >
                  {p.name}
                </button>
              ))}
            </div>

            <div id="pest-panel" role="tabpanel" aria-labelledby={`pest-tab-${pest.id}`} className="home-pest-panel" key={pest.id}>
              <ol className="home-pest-steps">
                {pest.steps.map((step) => (
                  <li key={step.title}>
                    <h3>{step.title}</h3>
                    <ul>{step.points.map((point) => <li key={point}>{point}</li>)}</ul>
                  </li>
                ))}
              </ol>
              <div className="home-pest-footer">
                <p className="home-pest-safety"><strong>Safety:</strong> {pest.safety}</p>
                <Link className="home-btn home-btn-gold" to={requestLink}>
                  Book an inspection for {pest.name.toLowerCase()}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Services ---------- */}
        <section className="home-services" id="services" aria-labelledby="services-title">
          <div className="home-wrap home-services-grid">
            <div className="home-services-intro">
              <h2 id="services-title">What we do</h2>
              <p className="home-history">
                Founded in {SINCE} as Pioneering Consolidated Industries, the company was renamed
                {" "}{COMPANY.name} in 2023.
              </p>
              <blockquote className="home-vision">
                <p>{COMPANY.vision}</p>
                <footer>Our vision</footer>
              </blockquote>
              <p className="home-mission"><strong>Our mission:</strong> {COMPANY.mission}</p>
              <img className="home-photo home-services-photo" src={foggingPhoto} alt="PCI team fogging a warehouse" />
            </div>
            <div>
              <ul className="home-service-list">
                {SERVICES.map((service) => (
                  <li key={service.name}>
                    <h3>{service.name}</h3>
                    <p>{service.text}</p>
                  </li>
                ))}
              </ul>
              <p className="home-more">
                We also offer {MORE_SERVICES.join(" and ").toLowerCase()} for businesses.
              </p>
              <img className="home-photo home-services-photo-2" src={indoorPhoto} alt="PCI technician treating along a skirting board indoors" />
            </div>
          </div>
        </section>

        {/* ---------- Approved chemicals (public list) ---------- */}
        <HomeChemicals />

        {/* ---------- How it works ---------- */}
        <section className="home-how" id="how" aria-labelledby="how-title">
          <div className="home-wrap">
            <h2 id="how-title">How it works</h2>
            <ol className="home-how-steps">
              {HOW_IT_WORKS.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
            <Link className="home-btn home-btn-solid home-btn-big" to={requestLink}>
              {user ? "Go to my pages" : "Create your account"}
            </Link>
          </div>
        </section>

        {/* ---------- Customer reviews (only ones the Main Admin published) ---------- */}
        <HomeReviews />

        {/* ---------- Customers ---------- */}
        <section className="home-customers" aria-labelledby="customers-title">
          <div className="home-wrap">
            <h2 id="customers-title">Trusted by</h2>
            <ul className="home-customer-list">
              {CUSTOMERS.map((name) => <li key={name}>{name}</li>)}
            </ul>
          </div>
        </section>

        {/* ---------- Contact ---------- */}
        <section className="home-contact" id="contact" aria-labelledby="contact-title">
          <div className="home-wrap home-contact-grid">
            <div>
              <h2 id="contact-title">Talk to us</h2>
              <p>Call the hotline, send an email, or create an account to request a service online.</p>
              <Link className="home-btn home-btn-gold home-btn-big" to={requestLink}>Request an inspection</Link>
            </div>
            <dl className="home-contact-list">
              <div><dt>Hotline</dt><dd><a href={contact.hotlineLink}>{contact.hotlineDisplay}</a></dd></div>
              <div><dt>Email</dt><dd><a href={`mailto:${contact.email}`}>{contact.email}</a></dd></div>
              <div>
                <dt>Office</dt>
                <dd>
                  {contact.address}
                  <br />
                  <a href={contact.mapLink} target="_blank" rel="noreferrer">Open in map</a>
                </dd>
              </div>
              <div><dt>Website</dt><dd><a href={COMPANY.websiteLink} target="_blank" rel="noreferrer">{COMPANY.website}</a></dd></div>
            </dl>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-wrap home-footer-inner">
          <p>© {new Date().getFullYear()} {COMPANY.name}. Pest control professionals, protecting your property and health.</p>
          <p>
            <Link to="/login">Staff sign in</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}

export default HomePage;
