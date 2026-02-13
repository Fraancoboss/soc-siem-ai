import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const { registerWithEmail } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      await registerWithEmail({ email, password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
      <div className="relative w-full max-w-lg rounded-2xl border border-soc-border/80 bg-soc-card/86 p-6 shadow-panel backdrop-blur-sm sm:p-7">
        <h1 className="text-2xl font-semibold text-soc-text">Create account</h1>
        <p className="mt-1 text-sm text-soc-muted">
          Start free and upgrade when your SOC needs premium coverage.
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-[0.08em] text-soc-muted">
              Email
            </span>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-[0.08em] text-soc-muted">
              Password
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium uppercase tracking-[0.08em] text-soc-muted">
              Confirm password
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            />
          </label>

          {error && (
            <p className="rounded-md border border-soc-critical/30 bg-soc-critical/10 px-3 py-2 text-sm text-soc-critical">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-3 text-sm text-soc-muted">
          <Link to="/login" className="font-medium text-soc-accent hover:underline">
            Already have an account?
          </Link>
          <Link to="/pricing" className="hover:text-soc-text">
            View pricing
          </Link>
          <Link to="/" className="hover:text-soc-text">
            Back to landing
          </Link>
        </div>
      </div>
    </div>
  );
}
