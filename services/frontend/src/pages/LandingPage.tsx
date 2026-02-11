import { Link } from "react-router-dom";

const FEATURES = [
  {
    title: "Real-time threat feed",
    description: "Continuously ingested cyber intelligence from trusted sources."
  },
  {
    title: "AI summaries",
    description: "Fast analyst-ready summaries for each security event."
  },
  {
    title: "Severity scoring",
    description: "Automated severity assessment to prioritize incident response."
  },
  {
    title: "Chat with threats",
    description: "Investigate each article contextually with AI-guided questions."
  }
];

export default function LandingPage() {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] grid-rows-[auto_auto_1fr] gap-10">
      <section className="rounded-2xl border border-soc-border bg-soc-card/80 p-8 shadow-panel backdrop-blur">
        <p className="text-xs uppercase tracking-[0.18em] text-soc-accent">
          Secure Core News
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight text-soc-text sm:text-5xl">
          AI-powered cyber threat intelligence
        </h1>
        <p className="mt-4 max-w-2xl text-base text-soc-muted">
          A blue-team workspace for monitoring, triaging, and investigating emerging
          threats with actionable AI-enriched intelligence.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            to="/register"
            className="rounded-md bg-soc-accent px-5 py-2.5 text-sm font-medium text-white transition hover:opacity-90"
          >
            Start for free
          </Link>
          <Link
            to="/pricing"
            className="rounded-md border border-soc-border bg-soc-accent-soft/40 px-5 py-2.5 text-sm font-medium text-soc-text transition hover:bg-soc-accent-soft"
          >
            View pricing
          </Link>
          <Link to="/login" className="text-sm font-medium text-soc-muted hover:text-soc-text">
            Already have an account? Sign in
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map((feature) => (
          <article
            key={feature.title}
            className="rounded-xl border border-soc-border bg-soc-card/75 p-5 shadow-panel"
          >
            <h2 className="text-base font-semibold text-soc-text">{feature.title}</h2>
            <p className="mt-2 text-sm text-soc-muted">{feature.description}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-soc-border bg-gradient-to-r from-soc-card to-soc-accent-soft/25 p-6">
        <p className="text-xs uppercase tracking-[0.16em] text-soc-muted">Mission-ready</p>
        <p className="mt-2 text-lg font-medium text-soc-text">
          Built for defenders who need clarity, speed, and confidence under pressure.
        </p>
      </section>
    </div>
  );
}
