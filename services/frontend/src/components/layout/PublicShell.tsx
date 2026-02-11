import { Link } from "react-router-dom";
import type { PropsWithChildren } from "react";

export default function PublicShell({ children }: PropsWithChildren) {
  return (
    <div className="min-h-screen overflow-y-auto text-soc-text">
      <div className="mx-auto min-h-screen w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full bg-soc-accent"
            style={{ boxShadow: "0 0 10px rgb(var(--soc-accent) / 0.6)" }}
          />
          <Link to="/" className="text-sm font-semibold tracking-wide text-soc-muted hover:text-soc-text">
            Secure Core News
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
