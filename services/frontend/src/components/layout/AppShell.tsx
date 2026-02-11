import { useEffect, useState, type PropsWithChildren } from "react";
import { NavLink } from "react-router-dom";

import { AlertBell } from "../alerts/AlertBell";
import { useAuth } from "../../context/AuthContext";

type ThemeMode = "dark" | "light";

const THEME_STORAGE_KEY = "soc_theme";

export default function AppShell({ children }: PropsWithChildren) {
  const { user, logout } = useAuth();
  const isPro = user?.plan === "pro";
  const isPremiumOrPro = user?.plan === "premium" || user?.plan === "pro";
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "dark";
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  return (
    <div className="h-screen overflow-hidden text-soc-text">
      <header className="h-16 border-b border-soc-border bg-soc-card/90 backdrop-blur">
        <div className="flex h-full w-full items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <span
              className="inline-block h-3 w-3 rounded-full bg-soc-accent"
              style={{ boxShadow: "0 0 14px rgb(var(--soc-accent) / 0.65)" }}
            />
            <h1 className="text-lg font-semibold tracking-wide text-soc-text">Secure Core News</h1>
          </div>

          <div className="flex items-center gap-2">
            <nav className="flex items-center gap-2">
              <NavLink
                to={isPro ? "/my-news" : "/account#billing"}
                className={({ isActive }) =>
                  `relative rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    !isPro
                      ? "cursor-not-allowed opacity-50 text-soc-muted"
                      : isActive
                        ? "bg-soc-accent text-white"
                        : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
              >
                {!isPro && (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                    className="absolute -right-1 -top-1 h-3.5 w-3.5 text-soc-muted"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-1.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6V4.5a2 2 0 1 0-4 0V7h4Z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
                My News
              </NavLink>
              <NavLink
                to="/dashboard"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-soc-accent text-white"
                      : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
              >
                Dashboard
              </NavLink>
              <NavLink
                to="/intel"
                title={
                  isPremiumOrPro
                    ? undefined
                    : "Feed remains available. Premium unlocks expanded AI chat limits."
                }
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-soc-accent text-white"
                      : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
              >
                Feed
              </NavLink>
              <NavLink
                to="/mitre"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-soc-accent text-white"
                      : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
                >
                MITRE
              </NavLink>
              <NavLink
                to="/notes"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-soc-accent text-white"
                      : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
              >
                Analyst Notes
              </NavLink>
              <NavLink
                to="/account"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-soc-accent text-white"
                      : "text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text"
                  }`
                }
              >
                Account
              </NavLink>
            </nav>

            <div className="flex items-center rounded-md border border-soc-border bg-soc-bg p-0.5">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`rounded px-2 py-1 text-xs font-medium transition ${
                  theme === "dark"
                    ? "bg-soc-accent text-white"
                    : "text-soc-muted hover:bg-soc-accent-soft"
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`rounded px-2 py-1 text-xs font-medium transition ${
                  theme === "light"
                    ? "bg-soc-accent text-white"
                    : "text-soc-muted hover:bg-soc-accent-soft"
                }`}
              >
                Light
              </button>
            </div>

            <AlertBell plan={user?.plan ?? "free"} />

            <span className="rounded-md border border-soc-border bg-soc-bg px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-soc-text">
              Plan: {(user?.plan ?? "free").toUpperCase()}
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded-md border border-soc-border px-3 py-1.5 text-sm text-soc-text hover:bg-soc-accent-soft"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="h-[calc(100vh-4rem)] w-full overflow-hidden px-3 py-3">
        {children}
      </main>
    </div>
  );
}
