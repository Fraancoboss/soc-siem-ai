import { Link, useLocation } from "react-router-dom";
import type { PropsWithChildren } from "react";

export default function PublicShell({ children }: PropsWithChildren) {
  const location = useLocation();
  const isLandingRoute = location.pathname === "/";

  return (
    <div
      className={
        isLandingRoute
          ? "public-shell h-screen overflow-hidden text-soc-text"
          : "public-shell min-h-screen overflow-y-auto text-soc-text"
      }
    >
      <div aria-hidden className="public-bg">
        <div className="public-bg-radar" />
        <div className="public-bg-particles" />
        <div className="public-bg-neural" />
      </div>

      <div
        className={
          isLandingRoute
            ? "relative z-10 h-screen w-screen max-w-none"
            : "relative z-10 mx-auto min-h-screen w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
        }
      >
        <div
          className={
            isLandingRoute
              ? "absolute left-4 top-3 z-20 flex items-center gap-2 rounded-md bg-soc-bg/60 px-2.5 py-1.5 backdrop-blur-sm sm:left-6 lg:left-8"
              : "mb-6 flex items-center gap-2"
          }
        >
          <span
            className="inline-block h-2.5 w-2.5 rounded-full bg-soc-accent"
            style={{ boxShadow: "0 0 10px rgb(var(--soc-accent) / 0.6)" }}
          />
          <Link to="/" className="text-sm font-semibold tracking-wide text-soc-muted hover:text-soc-text">
            Secure Core News
          </Link>
        </div>

        <div className={isLandingRoute ? "h-full" : ""}>{children}</div>
      </div>
    </div>
  );
}
