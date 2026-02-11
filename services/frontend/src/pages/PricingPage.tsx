import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { ApiRequestError, createCheckoutSession } from "../services/api";

export default function PricingPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPremium = user?.plan === "premium" || user?.plan === "pro";
  const billingCancelled = useMemo(
    () => searchParams.get("billing") === "cancelled",
    [searchParams]
  );

  const onUpgrade = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const result = await createCheckoutSession();
      window.location.href = result.checkout_url;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : "Unable to create checkout session";
      setError(message);
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="rounded-xl border border-soc-border bg-soc-card p-6 shadow-panel">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Pricing</p>
        <h1 className="mt-2 text-3xl font-semibold text-soc-text">One plan. Full visibility.</h1>
        <p className="mt-2 text-sm text-soc-muted">
          Premium unlocks unlimited AI interaction and deeper threat coverage.
        </p>
      </header>

      {billingCancelled && (
        <p className="rounded-md border border-soc-high/30 bg-soc-high/10 px-3 py-2 text-sm text-soc-high">
          Checkout was cancelled. You can retry anytime.
        </p>
      )}

      {error && (
        <p className="rounded-md border border-soc-critical/30 bg-soc-critical/10 px-3 py-2 text-sm text-soc-critical">
          {error}
        </p>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
          <h2 className="text-lg font-semibold text-soc-text">Free</h2>
          <p className="mt-1 text-sm text-soc-muted">Core blue-team monitoring</p>
          <ul className="mt-4 space-y-2 text-sm text-soc-text">
            <li>- Threat feed and dashboard</li>
            <li>- AI chat limited by article</li>
            <li>- Standard intelligence sources</li>
          </ul>
        </article>

        <article className="rounded-xl border border-soc-accent/40 bg-soc-accent-soft/30 p-5 shadow-panel">
          <h2 className="text-lg font-semibold text-soc-text">Premium</h2>
          <p className="mt-1 text-sm text-soc-muted">Advanced SOC workflow</p>
          <ul className="mt-4 space-y-2 text-sm text-soc-text">
            <li>- Unlimited AI threat chat</li>
            <li>- Premium source visibility</li>
            <li>- Faster investigative iteration</li>
          </ul>

          {user ? (
            <button
              type="button"
              onClick={() => void onUpgrade()}
              disabled={loading || isPremium}
              className="mt-6 rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPremium ? "Current plan" : loading ? "Redirecting..." : "Upgrade"}
            </button>
          ) : (
            <div className="mt-6 flex flex-wrap gap-2">
              <Link
                to="/register"
                className="rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white"
              >
                Start for free
              </Link>
              <Link
                to="/login"
                className="rounded-md border border-soc-border px-4 py-2 text-sm text-soc-text hover:bg-soc-card"
              >
                Sign in to upgrade
              </Link>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
