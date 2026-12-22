// Owner: Yasasmi. A number that counts up from 0 once it scrolls into view (home page facts).
// Screen readers get the final number at once. With "reduce motion" the final number is shown straight away.
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./homeEffects";

// Counts from 0 up to `to` once the number is visible. The final number is what screen readers get.
function CountUp({ to, suffix = "", duration = 1200 }) {
  const ref = useRef(null);
  // Start at the final number when animation is off or not supported
  const animate = !prefersReducedMotion() && typeof IntersectionObserver !== "undefined";
  const [value, setValue] = useState(animate ? 0 : to);

  useEffect(() => {
    const el = ref.current;
    if (!el || !animate) return undefined;
    let frame;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        setValue(Math.round(to * (1 - Math.pow(1 - t, 3)))); // ease out
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    observer.observe(el);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [to, duration, animate]);

  return (
    <span ref={ref} aria-label={`${to}${suffix}`}>
      <span aria-hidden="true">{value}{suffix}</span>
    </span>
  );
}

export default CountUp;
