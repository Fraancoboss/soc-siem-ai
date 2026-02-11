import { useEffect, useState, type FormEvent } from "react";

import { ApiRequestError, getUserProfile, upsertUserProfile } from "../services/api";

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

export default function ProfilePage() {
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      setLoading(true);
      setError(null);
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
        setError(err instanceof Error ? err.message : "Unable to load profile");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await upsertUserProfile(form);
      setSaved(true);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to save profile";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Technical Profile</p>
        <h1 className="mt-1 text-2xl font-semibold text-soc-text">Pro Intelligence context</h1>
        <p className="mt-2 text-sm text-soc-muted">
          Add professional context only. No personal or sensitive data.
        </p>
      </header>

      <form
        onSubmit={(event) => void onSubmit(event)}
        className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
              Role
            </span>
            <input
              value={form.role}
              onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}
              placeholder="SOC analyst"
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
              Sector
            </span>
            <input
              value={form.sector}
              onChange={(event) => setForm((prev) => ({ ...prev, sector: event.target.value }))}
              placeholder="finance"
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>
        </div>

        <div className="mt-4 grid gap-4">
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-[0.08em] text-soc-muted">
              Stack
            </span>
            <textarea
              rows={3}
              value={form.stack}
              onChange={(event) => setForm((prev) => ({ ...prev, stack: event.target.value }))}
              placeholder="Python, Docker, Kubernetes"
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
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
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>
        </div>

        {loading && <p className="mt-4 text-sm text-soc-muted">Loading profile...</p>}
        {error && (
          <p className="mt-4 rounded-md border border-soc-critical/30 bg-soc-critical/10 px-3 py-2 text-sm text-soc-critical">
            {error}
          </p>
        )}
        {saved && (
          <p className="mt-4 rounded-md border border-soc-low/30 bg-soc-low/10 px-3 py-2 text-sm text-soc-low">
            Profile saved.
          </p>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={loading || saving}
            className="rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>
    </div>
  );
}
