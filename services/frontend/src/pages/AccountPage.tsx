import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import {
  ApiRequestError,
  createCheckoutSession,
  getUserProfile,
  upsertUserProfile
} from "../services/api";

type AccountTab = "profile" | "billing" | "usage";

interface ProfileFormState {
  role: string;
  stack: string;
  sector: string;
  interests: string;
}

const EMPTY_FORM: ProfileFormState = {
  role: "",
  stack: "",
  sector: "",
  interests: ""
};

function getTabFromHash(hash: string): AccountTab {
  const value = hash.replace("#", "").toLowerCase();
  if (value === "billing") return "billing";
  if (value === "usage") return "usage";
  return "profile";
}

function formatMemberSince(value: string | undefined) {
  if (!value) return "n/a";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "n/a";
  return date.toLocaleDateString();
}

export default function AccountPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<AccountTab>(getTabFromHash(location.hash));
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  const isPremium = user?.plan === "premium";
  const isPro = user?.plan === "pro";
  const billingCancelled = useMemo(
    () => searchParams.get("billing") === "cancelled",
    [searchParams]
  );

  useEffect(() => {
    setActiveTab(getTabFromHash(location.hash));
  }, [location.hash]);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      setLoadingProfile(true);
      setProfileError(null);
      try {
        const profile = await getUserProfile();
        if (!active) return;
        setForm({
          role: profile.role ?? "",
          stack: profile.stack ?? "",
          sector: profile.sector ?? "",
          interests: profile.interests ?? ""
        });
      } catch (err) {
        if (!active) return;
        setProfileError(err instanceof Error ? err.message : "Unable to load profile");
      } finally {
        if (active) setLoadingProfile(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (searchParams.get("billing") !== "success") return;
    void (async () => {
      await refreshUser();
      navigate("/account#billing", { replace: true });
    })();
  }, [navigate, refreshUser, searchParams]);

  const selectTab = (tab: AccountTab) => {
    setActiveTab(tab);
    navigate(`/account#${tab}`, { replace: true });
  };

  const onSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileSaved(false);
    setProfileError(null);
    try {
      await upsertUserProfile(form);
      setProfileSaved(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to save profile";
      setProfileError(message);
    } finally {
      setSavingProfile(false);
    }
  };

  const onUpgrade = async () => {
    if (!user) return;
    setBillingLoading(true);
    setBillingError(null);
    try {
      const result = await createCheckoutSession();
      window.location.href = result.checkout_url;
    } catch (err) {
      const message =
        err instanceof ApiRequestError ? err.message : "Unable to create checkout session";
      setBillingError(message);
      setBillingLoading(false);
    }
  };

  const planBadgeClass =
    user?.plan === "pro"
      ? "border border-soc-low/40 bg-soc-low/10 text-soc-low"
      : user?.plan === "premium"
        ? "border border-soc-high/40 bg-soc-high/10 text-soc-high"
        : "border border-soc-border bg-soc-bg text-soc-muted";

  return (
    <div className="mx-auto h-full max-w-5xl space-y-4 overflow-y-auto pb-6">
      <header className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Account</p>
        <h1 className="mt-1 text-2xl font-semibold text-soc-text">Account Center</h1>
        <p className="mt-2 text-sm text-soc-muted">
          Manage your technical context, subscription tier, and AI access.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => selectTab("profile")}
          className={`rounded-md px-3 py-2 text-sm font-medium ${
            activeTab === "profile"
              ? "bg-soc-accent text-white"
              : "border border-soc-border bg-soc-card text-soc-text hover:bg-soc-accent-soft"
          }`}
        >
          Profile
        </button>
        <button
          type="button"
          onClick={() => selectTab("billing")}
          className={`rounded-md px-3 py-2 text-sm font-medium ${
            activeTab === "billing"
              ? "bg-soc-accent text-white"
              : "border border-soc-border bg-soc-card text-soc-text hover:bg-soc-accent-soft"
          }`}
        >
          Plan & Billing
        </button>
        <button
          type="button"
          onClick={() => selectTab("usage")}
          className={`rounded-md px-3 py-2 text-sm font-medium ${
            activeTab === "usage"
              ? "bg-soc-accent text-white"
              : "border border-soc-border bg-soc-card text-soc-text hover:bg-soc-accent-soft"
          }`}
        >
          Usage & AI
        </button>
      </div>

      {activeTab === "profile" && (
        <form onSubmit={(event) => void onSaveProfile(event)} className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <section className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
              <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
                Role & Sector
              </h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
                    Role
                  </span>
                  <input
                    value={form.role}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, role: event.target.value }))
                    }
                    placeholder="SOC analyst"
                    className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
                    Sector
                  </span>
                  <input
                    value={form.sector}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, sector: event.target.value }))
                    }
                    placeholder="finance"
                    className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
              <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
                Stack & Interests
              </h2>
              <div className="mt-4 grid gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
                    Stack
                  </span>
                  <textarea
                    rows={3}
                    value={form.stack}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, stack: event.target.value }))
                    }
                    placeholder="Python, Docker, Kubernetes"
                    className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
                    Interests
                  </span>
                  <textarea
                    rows={3}
                    value={form.interests}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, interests: event.target.value }))
                    }
                    placeholder="cloud security, malware, supply chain"
                    className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
                  />
                </label>
              </div>
            </section>
          </div>

          <aside className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Profile Summary
            </h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-lg border border-soc-border bg-soc-bg px-3 py-2">
                <p className="text-xs uppercase tracking-[0.08em] text-soc-muted">Email</p>
                <p className="mt-1 text-soc-text">{user?.email ?? "n/a"}</p>
              </div>
              <div className="rounded-lg border border-soc-border bg-soc-bg px-3 py-2">
                <p className="text-xs uppercase tracking-[0.08em] text-soc-muted">Current Plan</p>
                <span className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${planBadgeClass}`}>
                  {user?.plan ?? "free"}
                </span>
              </div>
              <div className="rounded-lg border border-soc-border bg-soc-bg px-3 py-2">
                <p className="text-xs uppercase tracking-[0.08em] text-soc-muted">Member Since</p>
                <p className="mt-1 text-soc-text">{formatMemberSince(user?.created_at)}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => selectTab("billing")}
              className="mt-4 rounded-md border border-soc-border px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
            >
              Go to billing
            </button>
          </aside>

          <div className="lg:col-span-2">
            {loadingProfile && <p className="text-sm text-soc-muted">Loading profile...</p>}
            {profileError && (
              <p className="mt-2 rounded-md border border-soc-critical/30 bg-soc-critical/10 px-3 py-2 text-sm text-soc-critical">
                {profileError}
              </p>
            )}
            {profileSaved && (
              <p className="mt-2 rounded-md border border-soc-low/30 bg-soc-low/10 px-3 py-2 text-sm text-soc-low">
                Profile saved.
              </p>
            )}
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={loadingProfile || savingProfile}
                className="rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save profile"}
              </button>
            </div>
          </div>
        </form>
      )}

      {activeTab === "billing" && (
        <div className="space-y-3 rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
          <div className="rounded-md border border-soc-border bg-soc-bg px-4 py-3 text-sm text-soc-text">
            Current plan:{" "}
            <span className="font-semibold uppercase tracking-[0.08em]">{user?.plan ?? "free"}</span>
          </div>

          {billingCancelled && (
            <p className="rounded-md border border-soc-high/30 bg-soc-high/10 px-3 py-2 text-sm text-soc-high">
              Checkout was cancelled. You can retry anytime.
            </p>
          )}
          {billingError && (
            <p className="rounded-md border border-soc-critical/30 bg-soc-critical/10 px-3 py-2 text-sm text-soc-critical">
              {billingError}
            </p>
          )}

          <section className="grid gap-3 lg:grid-cols-3">
            <article className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
              <h2 className="text-lg font-semibold text-soc-text">Free</h2>
              <p className="mt-1 text-sm text-soc-muted">Core blue-team monitoring</p>
              <ul className="mt-4 space-y-2 text-sm text-soc-text">
                <li>✓ Threat feed and dashboard</li>
                <li>✓ AI chat limited by article</li>
                <li>✓ Standard intelligence sources</li>
              </ul>
              {user?.plan === "free" && (
                <span className="mt-6 inline-block rounded-md border border-soc-low/40 bg-soc-low/10 px-3 py-2 text-sm font-medium text-soc-low">
                  Current plan
                </span>
              )}
            </article>

            <article className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
              <h2 className="text-lg font-semibold text-soc-text">Premium</h2>
              <p className="mt-1 text-sm text-soc-muted">Advanced SOC workflow</p>
              <p className="mt-1 text-xs text-soc-muted">$9/month</p>
              <ul className="mt-4 space-y-2 text-sm text-soc-text">
                <li>✓ Unlimited AI threat chat</li>
                <li>✓ Premium source visibility</li>
                <li>✓ Faster investigative iteration</li>
              </ul>

              {user ? (
                isPremium ? (
                  <span className="mt-6 inline-block rounded-md border border-soc-low/40 bg-soc-low/10 px-3 py-2 text-sm font-medium text-soc-low">
                    Current plan
                  </span>
                ) : isPro ? (
                  <span className="mt-6 inline-block rounded-md border border-soc-border px-3 py-2 text-sm font-medium text-soc-muted">
                    Current plan: Pro
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onUpgrade()}
                    disabled={billingLoading}
                    className="mt-6 rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {billingLoading ? "Redirecting..." : "Upgrade to Premium"}
                  </button>
                )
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
                    className="rounded-md border border-soc-border px-4 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
                  >
                    Sign in to upgrade
                  </Link>
                </div>
              )}
            </article>

            <article className="rounded-xl border border-soc-accent/40 bg-gradient-to-br from-soc-accent-soft/50 to-soc-accent-soft/20 p-5 shadow-panel">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-soc-text">Pro</h2>
                <span className="rounded-full bg-soc-accent/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-soc-accent">
                  Best value
                </span>
              </div>
              <p className="mt-1 text-sm text-soc-muted">Full SOC analyst toolkit</p>
              <ul className="mt-4 space-y-2 text-sm text-soc-text">
                <li>✓ Everything in Premium</li>
                <li>✓ Personalized threat feed (My News)</li>
                <li>✓ Profile-aware AI assistant</li>
                <li>✓ Priority source access</li>
              </ul>
              {user?.plan === "pro" ? (
                <span className="mt-6 inline-block rounded-md border border-soc-low/40 bg-soc-low/10 px-3 py-2 text-sm font-medium text-soc-low">
                  Current plan
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void onUpgrade()}
                  disabled={billingLoading}
                  className="mt-6 rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {billingLoading ? "Redirecting..." : "Upgrade to Pro"}
                </button>
              )}
            </article>
          </section>
        </div>
      )}

      {activeTab === "usage" && (
        <div className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
            Usage & AI Stats
          </h2>
          <div className="mt-6 grid gap-3 lg:grid-cols-3">
            <div className="rounded-lg border border-soc-border bg-soc-bg p-4 text-center">
              <p className="text-2xl font-bold text-soc-text">—</p>
              <p className="mt-1 text-xs text-soc-muted">Chat messages used</p>
            </div>
            <div className="rounded-lg border border-soc-border bg-soc-bg p-4 text-center">
              <p className="text-2xl font-bold text-soc-text">—</p>
              <p className="mt-1 text-xs text-soc-muted">AI tokens consumed</p>
            </div>
            <div className="rounded-lg border border-soc-border bg-soc-bg p-4 text-center">
              <p className="text-2xl font-bold text-soc-text">—</p>
              <p className="mt-1 text-xs text-soc-muted">Remaining quota</p>
            </div>
          </div>
          <p className="mt-4 text-center text-xs text-soc-muted">
            Detailed usage tracking coming soon. Upgrade to Pro for priority access.
          </p>
        </div>
      )}
    </div>
  );
}
