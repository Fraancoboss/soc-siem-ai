import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";

const HERO_LINE = "AI-powered cyber threat intelligence";

export default function LandingPage() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [typedLength, setTypedLength] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [footerProgress, setFooterProgress] = useState(0);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setPrefersReducedMotion(mediaQuery.matches);

    onChange();
    mediaQuery.addEventListener("change", onChange);

    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setTypedLength(HERO_LINE.length);
      setIsDeleting(false);
      return;
    }

    const timeoutMs = isDeleting ? 38 : 62;
    const idleMs = 1200;

    const timeoutId = window.setTimeout(() => {
      if (!isDeleting && typedLength < HERO_LINE.length) {
        setTypedLength((value) => value + 1);
        return;
      }

      if (!isDeleting && typedLength >= HERO_LINE.length) {
        setIsDeleting(true);
        return;
      }

      if (isDeleting && typedLength > 0) {
        setTypedLength((value) => value - 1);
        return;
      }

      setIsDeleting(false);
    }, !isDeleting && typedLength >= HERO_LINE.length ? idleMs : timeoutMs);

    return () => window.clearTimeout(timeoutId);
  }, [typedLength, isDeleting, prefersReducedMotion]);

  useEffect(() => {
    const pageElement = pageRef.current;
    if (!pageElement) {
      return;
    }

    const revealContactPx = prefersReducedMotion ? 0 : 0.5;
    let rafId = 0;

    const commitProgress = () => {
      rafId = 0;
      const nextProgress = pageElement.scrollTop > revealContactPx ? 1 : 0;
      setFooterProgress((current) => (Math.abs(current - nextProgress) < 0.01 ? current : nextProgress));
    };

    const onScroll = () => {
      if (rafId !== 0) {
        return;
      }

      rafId = window.requestAnimationFrame(commitProgress);
    };

    pageElement.scrollTop = 0;
    commitProgress();
    pageElement.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      pageElement.removeEventListener("scroll", onScroll);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [prefersReducedMotion]);

  const typedHeadline = HERO_LINE.slice(0, typedLength);

  const landingStyle = useMemo(
    () =>
      ({
        "--lp-footer-progress": footerProgress
      }) as CSSProperties,
    [footerProgress]
  );

  return (
    <div className="landing-min-page" ref={pageRef} style={landingStyle}>
      <section className="landing-min-screen">
        <div className="landing-min-content">
          <p className="lp-kicker">Active SOC Interface</p>
          <h1 className="landing-min-title">
            <span className="lp-title-main">{typedHeadline}</span>
            <span className="landing-caret" aria-hidden>
              |
            </span>
          </h1>
          <p className="landing-min-subtitle landing-fade-in">
            Real-time signals. AI reasoning. Actionable defense.
          </p>

          <div className="landing-min-actions">
            <Link to="/register" className="landing-cta lp-cta-main">
              Start free
            </Link>
            <Link to="/pricing" className="lp-cta-secondary">
              View pricing
            </Link>
            <Link to="/login" className="lp-signin-link">
              Already have an account? Sign in
            </Link>
          </div>
        </div>
      </section>

      <footer className={`lp-about-footer ${footerProgress > 0.02 ? "is-visible" : ""}`} id="about-developer">
        <p className="lp-about-kicker">About developer</p>
        <a className="lp-about-link" href="https://github.com/Fraancoboss" target="_blank" rel="noreferrer">
          Fraancoboss on GitHub
        </a>
      </footer>
    </div>
  );
}
