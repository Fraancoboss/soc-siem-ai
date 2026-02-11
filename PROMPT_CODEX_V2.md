PROMPT_FOR_CODEX:

You are implementing UI/UX improvements on the frontend of SOC-SIEM-AI, a cybersecurity intelligence platform.
Stack: React 18.3 + TypeScript (strict) + Vite 5 + TailwindCSS 3 + Recharts 2. No new npm dependencies allowed.
Frontend root: `services/frontend/`.

CRITICAL RULE: Read every file listed in a task BEFORE editing it. Do not guess any structure.

---

## TASK 1 — HEADER SUBSCRIPTION GATING UX

### Files to read
```
services/frontend/src/components/layout/AppShell.tsx
services/frontend/src/context/AuthContext.tsx
```

### Current state (verified)
- `AppShell.tsx` line 11: `const { user, logout } = useAuth()`
- Line 12: `const isPro = user?.plan === "pro"`
- Lines 38-51: "My News" nav is wrapped in `{isPro && (...)}` — completely hidden when not Pro.
- Lines 52-111: Dashboard, Feed, MITRE, Analyst Notes, Account nav items — always visible, no plan gating.
- User type has `plan: "free" | "premium" | "pro"`.
- Nav item active class: `bg-soc-accent text-white`.
- Nav item inactive class: `text-soc-muted hover:bg-soc-accent-soft hover:text-soc-text`.

### Changes required

**Step 1:** Add these derived booleans after line 12:
```tsx
const isPremiumOrPro = user?.plan === "premium" || user?.plan === "pro";
```

**Step 2:** Replace the conditional `{isPro && (...)}` block (lines 38-51) for "My News". Instead of hiding the item, ALWAYS render it but with conditional styling:

```tsx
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
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="absolute -right-1 -top-1 h-3.5 w-3.5 text-soc-muted">
      <path fillRule="evenodd" d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-1.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6V4.5a2 2 0 1 0-4 0V7h4Z" clipRule="evenodd" />
    </svg>
  )}
  My News
</NavLink>
```

**Step 3:** Apply the same pattern to these nav items, using the specified plan check:

| Nav item | Required plan | Variable to check |
|----------|--------------|-------------------|
| My News | Pro | `isPro` |
| Feed (AI chat toggle inside) | Premium+ | Keep nav always active. Chat gating is handled elsewhere. |
| Analyst Notes | Keep always visible | No change needed — the page itself is accessible to all. |

Do NOT gate Dashboard, MITRE, Feed, or Account. Only gate "My News" visually.

**Step 4:** The "My News" route in App.tsx (line 39) already redirects non-Pro users to `/account#billing`. Do NOT change App.tsx.

---

## TASK 2 — COMPLETE REDESIGN OF ACCOUNT PAGE

### Files to read
```
services/frontend/src/pages/AccountPage.tsx
services/frontend/src/services/api.ts
services/frontend/src/types/api.ts
```

### Current state (verified)
- AccountPage has 2 tabs: Profile and Plan & Billing.
- Profile tab: form with role, sector, stack, interests fields in a single card.
- Billing tab: shows current plan badge + two cards (Free, Premium) in a 2-col grid.
- No Pro plan card exists.
- No usage/stats section exists.
- Layout: `mx-auto max-w-5xl space-y-4` — uses natural vertical flow with no height constraint.

### Changes required

**Replace the entire JSX return of AccountPage** with this structure:

#### Section A: Header (keep existing, minor update)
Keep the existing header but change the `<h1>` text to "Account Center".

#### Section B: Three tabs instead of two
Add a third tab: "Usage & AI".
```tsx
type AccountTab = "profile" | "billing" | "usage";
```
Add the tab button after "Plan & Billing" using the same button pattern.

#### Section C: Profile tab (update layout)
Keep the existing form but restructure:
- Wrap in a `grid gap-4 lg:grid-cols-2` layout.
- Left column: two cards stacked
  - Card 1: Role + Sector fields (existing)
  - Card 2: Stack + Interests textareas (existing)
- Right column: single card with summary
  - Show email: `user?.email`
  - Show plan badge: colored `<span>` with plan name
  - Show member since: `user?.created_at` formatted as date
  - Show a "Go to billing" link

Each card uses: `rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel`.

#### Section D: Billing tab (add Pro plan)
Restructure to a 3-column grid: `grid gap-4 lg:grid-cols-3`.

**Free card** (keep existing content but add):
- A checkmark icon before each feature bullet.
- If user is on Free plan, show "Current plan" badge instead of nothing.

**Premium card** (keep existing content but add):
- Price hint: "$9/month" text below the title.
- If user is on Premium, show "Current plan" badge and disable button.
- If user is on Free, show "Upgrade to Premium" button (existing logic).
- If user is on Pro, show "Current plan: Pro" and disable.

**Pro card** (NEW — add after Premium):
```tsx
<article className="rounded-xl border border-soc-accent/40 bg-gradient-to-br from-soc-accent-soft/50 to-soc-accent-soft/20 p-5 shadow-panel">
  <div className="flex items-center gap-2">
    <h2 className="text-lg font-semibold text-soc-text">Pro</h2>
    <span className="rounded-full bg-soc-accent/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-soc-accent">Best value</span>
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
```

#### Section E: Usage tab (NEW)
Display a placeholder card since no usage API endpoint exists yet:

```tsx
{activeTab === "usage" && (
  <div className="rounded-xl border border-soc-border bg-soc-card p-5 shadow-panel">
    <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">Usage & AI Stats</h2>
    <div className="mt-6 grid gap-4 lg:grid-cols-3">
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
```

#### Layout constraint
The outer `div` must use `h-full overflow-y-auto` so internal scroll works within the AppShell main area. Change the root from `mx-auto max-w-5xl space-y-4` to `mx-auto h-full max-w-5xl space-y-4 overflow-y-auto pb-6`.

---

## TASK 3 — FIX BOTTOM MARGIN CLIPPING IN DASHBOARD

### Files to read
```
services/frontend/src/pages/DashboardPage.tsx
```

### Current state (verified)
- Root grid: `grid h-full grid-rows-[auto_auto_minmax(0,1fr)] gap-3 overflow-hidden`.
- Third row (tab content): `grid min-h-0 gap-3 overflow-y-auto pr-1`.
- Chart containers: `h-[240px] min-h-[200px]`.
- Some panels clip bottom content because the scrollable area does not have bottom padding.

### Changes required

**Step 1:** Add `pb-4` to the scrollable content container (the `div` with `overflow-y-auto`) in all three tab branches. This ensures content never touches the bottom edge.

**Step 2:** For every panel inside the scrollable area, verify the wrapper `<div>` has `overflow-hidden` so content does not bleed outside the border radius.

**Step 3:** In the Hardware Supply Chain tab specifically, ensure the combined chart panel at the bottom has `mb-2` so it does not clip against the scroll container edge.

**Step 4:** In each of the three tab content areas, ensure:
- The outer container uses `min-h-0` (already present — verify).
- Each child panel uses `overflow-hidden`.
- No table or chart row touches the bottom border of its container. Add `pb-1` inside any panel that has a table body.

Do NOT change the grid-rows template. Only add padding/margin to prevent clipping.

---

## TASK 4 — HARDWARE SUPPLY CHAIN PANEL IMPROVEMENTS

### Files to read
```
services/frontend/src/pages/DashboardPage.tsx
services/frontend/src/types/api.ts (lines 237-248)
services/frontend/src/services/api.ts (line 135-136)
```

### Current state (verified)
- `HardwarePricesResponse` has: `range_months`, `series: PriceSeriesData[]`, `memory_prices_note`, `last_sync_at`.
- Each `PriceSeriesData` has: `series_key`, `source`, `points: DashboardTimeSeriesPoint[]`.
- DashboardPage hardware tab (lines 815-881): 3 KPI cards + 3 chart panels.
- The `series` array may contain entries with `series_key` values like `"semiconductor_index"`, `"memory_index"`.
- Charts use `LineChart` from Recharts.

### Changes required

**Step 1:** Add a third KPI card for "Trend direction". Compute it from the last two points of the semiconductor series:
```tsx
const semiSeries = hardwareData?.series.find((s) => s.series_key.includes("semiconductor"));
const semiPoints = semiSeries?.points ?? [];
const lastTwo = semiPoints.slice(-2);
const trendDirection =
  lastTwo.length < 2 ? "N/A" : lastTwo[1].value > lastTwo[0].value ? "↑ Up" : lastTwo[1].value < lastTwo[0].value ? "↓ Down" : "→ Flat";
```
Add KPI card: `<KpiCard label="Trend (Semiconductor)" value={trendDirection} />`.

**Step 2:** Add empty state handling. Before rendering charts, check if series data exists:
```tsx
{semiPoints.length === 0 ? (
  <div className="flex h-full items-center justify-center text-sm text-soc-muted">
    No data available yet
  </div>
) : (
  <ResponsiveContainer width="100%" height="100%">
    {/* existing chart */}
  </ResponsiveContainer>
)}
```
Apply this pattern to ALL three chart panels in the hardware tab.

**Step 3:** Add `last_sync_at` display. In the hardware KPI row, after the KPI cards, add:
```tsx
{hardwareData?.last_sync_at && (
  <p className="col-span-full text-right text-[11px] text-soc-muted">
    Last synced: {new Date(hardwareData.last_sync_at).toLocaleDateString()}
  </p>
)}
```

---

## TASK 5 — MITRE PAGE: COMPLETE OVERHAUL WITH LIVE DATA

### Files to read
```
services/frontend/src/pages/MitrePage.tsx
services/frontend/src/pages/DashboardPage.tsx (lines 310-321, 601-694 for MITRE data usage)
services/frontend/src/services/api.ts (getMitreSummary)
services/frontend/src/types/api.ts (MitreSummaryResponse, MitreSummaryItem)
services/frontend/src/components/ui/Panel.tsx
services/frontend/src/components/ui/InfoTooltip.tsx (if exists from prior changes)
```

### Current state (verified)
- MitrePage uses hardcoded mock data: `TOP_TECHNIQUES` (4 items) and `TOP_TACTICS` (4 items).
- Layout: header + two panels side-by-side.
- "Coming soon" badge in header.
- API endpoint exists: `getMitreSummary(days)` returns `MitreSummaryResponse` with `top_tactics: MitreSummaryItem[]` and `top_techniques: MitreSummaryItem[]`.
- DashboardPage already calls `getMitreSummary(30)` at line 321 and renders MITRE data in the Threat tab (lines 601-694).
- `MitreSummaryItem` has: `id: string`, `name: string`, `count: number`.

### Changes required

**Step 1: Replace mock data with live API call.**

Delete the hardcoded `TOP_TECHNIQUES` and `TOP_TACTICS` constants. Add state and effect:

```tsx
import { useEffect, useState } from "react";
import { getMitreSummary } from "../services/api";
import type { MitreSummaryResponse } from "../types/api";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Panel from "../components/ui/Panel";

const CHART_GRID = "rgb(var(--soc-chart-grid))";
const CHART_TEXT = "rgb(var(--soc-chart-text))";
const CHART_PRIMARY = "rgb(var(--soc-accent))";
const CHART_SECONDARY = "rgb(var(--soc-low))";

export default function MitrePage() {
  const [data, setData] = useState<MitreSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [days] = useState(30);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMitreSummary(days)
      .then((res) => { if (active) setData(res); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [days]);
```

**Step 2: Add KPI cards row.**

Compute from the loaded data:
```tsx
const topTactic = data?.top_tactics[0];
const topTechnique = data?.top_techniques[0];
const totalTechniques = data?.top_techniques.reduce((sum, t) => sum + t.count, 0) ?? 0;
```

Render 3 KPI cards:

| Label | Value |
|-------|-------|
| Top tactic | `topTactic?.name ?? "—"` |
| Top technique | `topTechnique ? \`${topTechnique.id} ${topTechnique.name}\` : "—"` |
| Technique hits (last {days}d) | `totalTechniques` |

Use the same KPI card style from DashboardPage: `h-[72px] rounded-xl border border-soc-border bg-soc-card px-3 py-2 shadow-panel`.

**Step 3: Add two bar charts.**

Row 2: `grid min-h-0 grid-cols-1 gap-4 lg:grid-cols-2`.

**Chart A — Top Tactics:**
```tsx
<Panel title="Top Tactics" tooltip="Most frequently observed MITRE ATT&CK tactics across analyzed threat intelligence. Higher counts indicate tactics that appear more often in current threats.">
  <div className="h-[220px]">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data?.top_tactics ?? []} layout="vertical" margin={{ left: 80, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: CHART_TEXT }} />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: CHART_TEXT }} width={75} />
        <Tooltip contentStyle={{ backgroundColor: "rgb(var(--soc-card))", border: "1px solid rgb(var(--soc-border))", borderRadius: 8, fontSize: 12, color: "rgb(var(--soc-text))" }} />
        <Bar dataKey="count" fill={CHART_PRIMARY} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
</Panel>
```

**Chart B — Top Techniques:**
Same structure but with `data?.top_techniques ?? []`, `dataKey="name"` for YAxis, `fill={CHART_SECONDARY}`, and tooltip text: "Most frequently mapped ATT&CK techniques. These represent specific adversary behaviors detected in recent threat intelligence."

**Step 4: Add techniques table.**

Row 3: `min-h-0 overflow-hidden`.

```tsx
<Panel title="Technique Details" tooltip="Detailed breakdown of the top 10 MITRE ATT&CK techniques with their official IDs. Use these IDs to look up mitigations in the MITRE knowledge base.">
  <div className="max-h-[200px] overflow-y-auto">
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 bg-soc-card text-xs uppercase text-soc-muted">
        <tr>
          <th className="px-3 py-2">ID</th>
          <th className="px-3 py-2">Name</th>
          <th className="px-3 py-2 text-right">Count</th>
        </tr>
      </thead>
      <tbody>
        {(data?.top_techniques ?? []).slice(0, 10).map((t) => (
          <tr key={t.id} className="border-t border-soc-border hover:bg-soc-table-row-hover/70">
            <td className="px-3 py-2 font-mono text-xs text-soc-accent">{t.id}</td>
            <td className="px-3 py-2 text-soc-text">{t.name}</td>
            <td className="px-3 py-2 text-right text-soc-muted">{t.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
</Panel>
```

**Step 5: Assemble the full page layout.**

Remove the "Coming soon" badge. The page now has live data.

```tsx
return (
  <div className="grid h-full grid-rows-[auto_auto_minmax(0,1fr)_minmax(0,1fr)] gap-3 overflow-hidden">
    {/* Row 0: Header */}
    <header className="rounded-xl border border-soc-border bg-soc-card px-4 py-2 shadow-panel">
      <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">MITRE Dashboard</p>
      <h1 className="mt-1 text-xl font-semibold text-soc-text">ATT&CK Intelligence Map</h1>
    </header>

    {/* Row 1: KPI cards */}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {/* 3 KPI cards here */}
    </div>

    {/* Row 2: Two bar charts */}
    <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2">
      {/* Chart A + Chart B here */}
    </div>

    {/* Row 3: Techniques table */}
    <div className="min-h-0 overflow-hidden">
      {/* Table panel here */}
    </div>
  </div>
);
```

**Step 6: Add loading and empty states.**

```tsx
{loading && (
  <div className="flex h-32 items-center justify-center text-sm text-soc-muted">Loading MITRE data...</div>
)}
{!loading && !data && (
  <div className="flex h-32 items-center justify-center text-sm text-soc-muted">No MITRE data available yet</div>
)}
```

---

## TASK 6 — GLOBAL VISUAL CONSTRAINTS

### Files to check and fix if needed
```
services/frontend/src/pages/DashboardPage.tsx
services/frontend/src/pages/MitrePage.tsx
services/frontend/src/pages/AccountPage.tsx
services/frontend/src/components/layout/AppShell.tsx
services/frontend/src/components/ui/Panel.tsx
services/frontend/src/index.css
```

### Rules to verify and enforce

1. **No global scroll in any dashboard page.** The AppShell `<main>` is `overflow-hidden`. Each page must manage its own scrolling only within internal containers (`overflow-y-auto` on table bodies, list panels, etc.).

2. **Consistent padding.** All pages must use uniform spacing:
   - Panel padding: `p-3` or `p-5` (not mixed within same page).
   - Grid gaps: `gap-2` or `gap-3` (consistent within each page).
   - No `gap-4` or larger inside dashboard grid layouts.

3. **Theme tokens.** Every visual element must use theme-aware CSS variable classes:
   - Backgrounds: `bg-soc-card`, `bg-soc-bg`, `bg-soc-input-bg`, `bg-soc-table-bg`.
   - Text: `text-soc-text`, `text-soc-muted`.
   - Borders: `border-soc-border`.
   - Never use hardcoded colors like `bg-gray-800`, `text-white` (except on accent-colored elements), `bg-slate-*`, etc.

4. **No broken empty states.** If any data is null/empty, show a placeholder instead of blank space or errors.

---

## CONSTRAINTS

1. Do NOT modify files outside `services/frontend/src/`.
2. Do NOT install new npm packages.
3. Do NOT change route paths in App.tsx.
4. Do NOT modify AuthContext.tsx, auth.ts, or api.ts.
5. Do NOT break existing functionality: chat sidebar, article feed, login/register, billing flow.
6. Do NOT add code comments explaining changes.
7. Do NOT create documentation files.
8. TypeScript strict mode is ON. No `any` types. All new code must be fully typed.
9. Build must pass with zero errors.

---

## VALIDATION

After all tasks are complete, run:

```bash
cd services/frontend && npm run build
```

Then confirm:
- [ ] Build succeeds with zero errors.
- [ ] AppShell header shows "My News" with lock icon and grey style when user is not Pro.
- [ ] Clicking locked "My News" navigates to `/account#billing`.
- [ ] Account page has 3 tabs: Profile, Plan & Billing, Usage & AI.
- [ ] Billing tab shows 3 plan cards: Free, Premium, Pro.
- [ ] Pro card shows "Current plan" badge when user is on Pro.
- [ ] Usage tab shows placeholder cards.
- [ ] Dashboard panels have bottom padding — no content clips.
- [ ] Hardware tab shows trend direction KPI and "No data available yet" fallback.
- [ ] MITRE page loads live data from API (no hardcoded mock data).
- [ ] MITRE page has 3 KPI cards, 2 bar charts, 1 table.
- [ ] No global page scroll on Dashboard or MITRE pages.

---

## OUTPUT FORMAT

Provide:

### 1. Files modified
```
path/to/file.tsx
```

### 2. Files created
```
path/to/new/file.tsx
```

### 3. Summary (one line per file)
```
AppShell.tsx — Added subscription gating UX with lock icon for non-Pro nav items
AccountPage.tsx — Redesigned with 3 tabs, Pro plan card, usage placeholder
DashboardPage.tsx — Fixed bottom clipping, added hardware trend KPI and empty states
MitrePage.tsx — Full overhaul with live API data, KPIs, bar charts, techniques table
```

### 4. Build output
```
$ cd services/frontend && npm run build
# Paste output confirming success
```

Execute all 6 tasks in order. Do not skip any. Do not partially implement any.
