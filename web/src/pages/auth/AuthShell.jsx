import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import inspection from "../../assets/home/inspection-kitchen.jpg";
import outdoor from "../../assets/home/treatment-outdoor.jpg";
import fogging from "../../assets/home/fogging-warehouse.jpg";
import "./AuthShell.css";

// True when the visitor asked their device for less motion
const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The picture panel shows these one at a time (the dots below change the slide).
const SLIDES = [
  { image: inspection, text: "Inspections explained before any treatment starts." },
  { image: outdoor, text: "Safe treatments, using only approved chemicals." },
  { image: fogging, text: "Request, track and review every visit online." },
];

// Shared frame of the Sign in and Create account pages:
// picture panel on the left (hidden detail on phones), the form on the right.
// The whole thing is sized to the screen so the form does not need page scrolling.
function AuthShell({ children }) {
  const [slide, setSlide] = useState(0);

  // Change slide every 6 seconds (not at all when the person asked for less motion)
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const id = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 6000);
    return () => clearInterval(id);
  }, [slide]);

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-visual">
          {SLIDES.map((s, i) => (
            <img
              key={s.image}
              src={s.image}
              alt=""
              className={"auth-slide" + (i === slide ? " is-active" : "")}
            />
          ))}
          <div className="auth-visual-shade" />

          <div className="auth-visual-top">
            <Link to="/" className="auth-logo" aria-label="PCI Colombo home page">
              <span className="auth-logo-mark">PCI</span>
              <span className="auth-logo-name">PCI Colombo</span>
            </Link>
            <Link to="/" className="auth-back">
              Back to website <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="auth-visual-bottom">
            <p className="auth-tagline" key={slide} aria-live="polite">{SLIDES[slide].text}</p>
            <div className="auth-dots">
              {SLIDES.map((s, i) => (
                <button
                  key={s.image}
                  type="button"
                  className={"auth-dot" + (i === slide ? " is-active" : "")}
                  onClick={() => setSlide(i)}
                  aria-label={`Show picture ${i + 1} of ${SLIDES.length}`}
                  aria-current={i === slide}
                />
              ))}
            </div>
            <p className="auth-copy">© 2026 PCI Colombo. All rights reserved.</p>
          </div>
        </aside>

        <main className="auth-form login-card">
          <div className="auth-inner">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default AuthShell;
