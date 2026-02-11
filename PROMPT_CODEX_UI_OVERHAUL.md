# Prompt for Codex: SOC-SIEM-AI Frontend UI/UX Overhaul

Copy everything below the `---` line and paste it into Codex.

---

PROMPT_FOR_CODEX:

You are working on the frontend of SOC-SIEM-AI, a cybersecurity intelligence platform.
Stack: React 18 + TypeScript + Vite + TailwindCSS + Recharts. No new dependencies allowed.

The frontend lives at `services/frontend/`. You must read every file listed below before making any change. Do not guess structure — read first, then edit.

## FILES YOU MUST READ BEFORE ANY EDIT

```
services/frontend/src/index.css
services/frontend/tailwind.config.js
services/frontend/src/App.tsx
services/frontend/src/main.tsx
services/frontend/src/components/layout/AppShell.tsx
services/frontend/src/components/layout/PublicShell.tsx
services/frontend/src/pages/DashboardPage.tsx
services/frontend/src/pages/IntelWorkspacePage.tsx
services/frontend/src/pages/MyNewsPage.tsx
services/frontend/src/pages/AccountPage.tsx
services/frontend/src/pages/ArticlesPage.tsx
services/frontend/src/components/ui/Panel.tsx
services/frontend/src/components/ui/StatCard.tsx
services/frontend/src/components/ui/SeverityBadge.tsx
services/frontend/src/components/ui/Pagination.tsx
services/frontend/src/components/articles/ArticleCard.tsx
services/frontend/src/components/articles/ArticlesTable.tsx
services/frontend/src/components/articles/ArticleFeed.tsx
services/frontend/src/components/chat/ArticleChatSidebar.tsx
services/frontend/src/components/filters/FiltersSidebar.tsx
services/frontend/src/components/charts/BarList.tsx
services/frontend/src/hooks/useStatsDashboard.ts
services/frontend/src/hooks/useArticles.ts
services/frontend/src/services/api.ts
services/frontend/src/context/AuthContext.tsx
```

## CURRENT STATE (verified — do not contradict)

- AppShell root: `h-screen overflow-hidden`. Header: `h-16`. Main area: `h-[calc(100vh-4rem)] overflow-hidden px-4 py-4`.
- Theme toggle exists in AppShell header. It sets `data-theme="light"` or `data-theme="dark"` on `<html>` and stores in localStorage as `"soc_theme"`.
- CSS variables are defined in `index.css` under `:root` (dark) and `html[data-theme="light"]` (light). Format: `--soc-bg: R G B` used as `rgb(var(--soc-bg))`.
- Existing vars: `--soc-bg`, `--soc-card`, `--soc-border`, `--soc-text`, `--soc-ai-text`, `--soc-muted`, `--soc-accent`, `--soc-accent-soft`, `--soc-glow-1/2/3`.
- DashboardPage uses `grid h-full grid-rows-[auto_auto_minmax(0,1fr)] gap-3 overflow-hidden`. The third row has `overflow-y-auto` — this is the current scroll container.
- Charts use Recharts with color constants referencing CSS vars: `CHART_GRID_COLOR`, `CHART_TICK_COLOR`, `CHART_PRIMARY_COLOR`, `CHART_SECONDARY_COLOR`, `CHART_TERTIARY_COLOR`.
- Chart containers are `h-[240px] min-h-[200px]`.
- KPI cards are `h-[92px]` with accent and neutral variants.
- Panel.tsx has hardcoded `shadow-panel` which is defined in tailwind.config.js as `"0 16px 36px -24px rgba(0, 184, 255, 0.45)"` — this does NOT adapt to light theme.
- Three dashboard tabs exist: "Threat Posture Overview", "AI Benchmarks", "Hardware Supply Chain Prices".
- IntelWorkspacePage and MyNewsPage use fade gradients for scroll areas with `rgba(var(--soc-bg), ...)`.
- ArticleChatSidebar uses `text-[rgb(var(--soc-ai-text))]` for markdown rendering.

## TASK 1: ELIMINATE GLOBAL SCROLL IN DASHBOARD

### Problem
The dashboard's third grid row (`overflow-y-auto`) causes full-page scrolling when content exceeds viewport height. Users must scroll to see all charts.

### Solution
Restructure each dashboard tab so ALL content fits within the viewport without global scroll.

### Exact implementation for each tab

**For ALL three tabs, apply this grid structure inside the scrollable area:**

```tsx
<div className="grid h-full grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-2 overflow-hidden">
  {/* Row 1: KPI cards — auto height, no scroll */}
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
    {/* KPI cards here */}
  </div>

  {/* Row 2: Primary charts — fills available space, no scroll */}
  <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
    {/* Chart panels here — each with overflow-hidden */}
  </div>

  {/* Row 3: Secondary panel — fills remaining space */}
  <div className="min-h-0 overflow-hidden">
    {/* Table or chart with internal overflow-y-auto */}
  </div>
</div>
```

### KPI card changes
- Reduce height from `h-[92px]` to `h-[72px]`.
- Reduce internal padding from `p-4` to `px-3 py-2`.
- Reduce title font size to `text-[11px]`.
- Keep value font size at `text-2xl` or reduce to `text-xl` if needed.

### Chart panel changes
- Remove fixed `h-[240px] min-h-[200px]`.
- Replace with `h-full min-h-0` so charts fill their grid cell.
- The Recharts `<ResponsiveContainer>` already uses `width="100%" height="100%"` — this will work automatically.
- Add `overflow-hidden` to each chart panel wrapper.

### Table panel changes
- Container: `h-full min-h-0 overflow-hidden rounded-xl border border-soc-border bg-soc-card`.
- Table header: sticky with `sticky top-0 z-10 bg-soc-card`.
- Table body wrapper: `overflow-y-auto` with `max-h-full`.

### Rules
- The outer container of each tab content MUST have `overflow-hidden` — never `overflow-y-auto`.
- Only table bodies and list containers may have `overflow-y-auto`.
- Do NOT use any `max-h-[Npx]` on the outer layout. Use `minmax(0, 1fr)` grid rows to distribute space.

## TASK 2: COMPLETE LIGHT/DARK THEME SYSTEM

### Problem
Light theme only changes the background. Cards, inputs, tables, charts, and shadows still look dark-themed.

### Step 2.1: Add missing CSS variables in `index.css`

Add these variables to BOTH `:root` (dark) and `html[data-theme="light"]`:

```css
/* Dark theme (add to :root) */
--soc-input-bg: 15 30 50;
--soc-table-bg: 8 18 30;
--soc-table-row-hover: 18 36 56;
--soc-chart-grid: 29 48 68;
--soc-chart-text: 137 166 195;
--soc-shadow-color: 0 184 255;
--soc-shadow-opacity: 0.35;

/* Light theme (add to html[data-theme="light"]) */
--soc-input-bg: 245 248 252;
--soc-table-bg: 250 252 255;
--soc-table-row-hover: 235 242 250;
--soc-chart-grid: 200 215 230;
--soc-chart-text: 80 100 130;
--soc-shadow-color: 100 140 180;
--soc-shadow-opacity: 0.15;
```

### Step 2.2: Update `tailwind.config.js`

In the `extend.colors` section, add:

```js
"soc-input-bg": "rgb(var(--soc-input-bg) / <alpha-value>)",
"soc-table-bg": "rgb(var(--soc-table-bg) / <alpha-value>)",
"soc-table-row-hover": "rgb(var(--soc-table-row-hover) / <alpha-value>)",
```

Replace the hardcoded `boxShadow.panel` with:

```js
boxShadow: {
  panel: "0 12px 28px -16px rgb(var(--soc-shadow-color) / var(--soc-shadow-opacity))",
}
```

### Step 2.3: Update components to use theme-aware classes

**Panel.tsx:**
- No change needed — already uses `bg-soc-card border-soc-border`. Shadow will now be theme-aware after Step 2.2.

**ArticlesTable.tsx:**
- Change table root `bg-soc-card` to `bg-soc-table-bg`.
- Change header row `bg-soc-accent-soft/50` — keep as is, this works in both themes.
- Change hover rows: `hover:bg-soc-table-row-hover`.

**FiltersSidebar.tsx:**
- Any `<input>` or `<select>` elements: add `bg-soc-input-bg text-soc-text border-soc-border`.

**DashboardPage.tsx:**
- Update chart color constants:
  ```tsx
  const CHART_GRID_COLOR = "rgb(var(--soc-chart-grid))";
  const CHART_TICK_COLOR = "rgb(var(--soc-chart-text))";
  ```
  Keep `CHART_PRIMARY_COLOR`, `CHART_SECONDARY_COLOR`, `CHART_TERTIARY_COLOR` as they are — they already use CSS vars that change per theme.

**ArticleChatSidebar.tsx:**
- Input area at bottom: ensure it uses `bg-soc-input-bg text-soc-text border-soc-border`.
- Assistant message bubble: verify `bg-transparent` works in light theme. If not, change to `bg-soc-card`.

**AccountPage.tsx:**
- Any form inputs: `bg-soc-input-bg text-soc-text border-soc-border`.

**BarList.tsx:**
- Background bar: verify uses `bg-soc-accent-soft`. If hardcoded, replace with CSS var equivalent.

**Body gradient in index.css:**
- The glow variables `--soc-glow-1/2/3` are already defined per theme. Verify they produce a subtle, appropriate look in light mode. If the light theme glows are too strong, reduce their opacity to 0.03-0.05.

### Step 2.4: Verification checklist

After all changes, visually verify in BOTH themes:
- [ ] Cards have appropriate background (dark blue in dark, white in light).
- [ ] Text is readable (light text on dark bg, dark text on light bg).
- [ ] Borders are visible but subtle in both themes.
- [ ] Shadows are visible and appropriate (cyan glow in dark, gray shadow in light).
- [ ] Chart axes, grid lines, and labels are readable in both themes.
- [ ] Input fields have distinct background from cards.
- [ ] Table header is distinguishable from rows.
- [ ] Table row hover is visible in both themes.
- [ ] Severity badges (critical/high/low) are readable in both themes.
- [ ] Chat sidebar text is readable in both themes.

## TASK 3: ADD INFORMATIONAL TOOLTIPS TO EVERY DASHBOARD PANEL

### Implementation

Create a new component `services/frontend/src/components/ui/InfoTooltip.tsx`:

```tsx
import { useState } from "react";

export function InfoTooltip({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative ml-auto cursor-help"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-soc-border text-[11px] text-soc-muted hover:border-soc-accent hover:text-soc-accent">
        ?
      </span>
      {visible && (
        <span className="absolute right-0 top-7 z-50 w-64 rounded-lg border border-soc-border bg-soc-card p-3 text-xs leading-relaxed text-soc-text shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}
```

### Where to add tooltips

Update `Panel.tsx` to accept an optional `tooltip?: string` prop. When present, render `<InfoTooltip text={tooltip} />` in the header next to the title (inside the existing `<header>` flex container, after the `<h2>`).

### Tooltip texts to use

**Threat Posture Overview tab:**

| Panel | Tooltip text |
|-------|-------------|
| Total KEV entries | "Total vulnerabilities in CISA's Known Exploited Vulnerabilities catalog. These are confirmed actively exploited in the wild." |
| High-risk KEV | "KEV entries with EPSS probability above 0.7. A high count means many actively exploited vulnerabilities also have high predicted exploitation probability." |
| Avg EPSS | "Average EPSS (Exploit Prediction Scoring System) score across all tracked vulnerabilities. Scale 0-1, where higher means more likely to be exploited in the next 30 days." |
| Top vendor | "The vendor with the most entries in the KEV catalog. Indicates which software vendor's products are most frequently targeted." |
| KEV Timeline | "Timeline of new KEV entries added over time. Spikes indicate periods of increased active exploitation discoveries." |
| EPSS Distribution | "Distribution of EPSS scores across all tracked vulnerabilities. Shows how many vulnerabilities fall into each probability range." |
| Top Vendors by KEV count | "Vendors ranked by number of their products appearing in the KEV catalog. Helps prioritize vendor risk assessment." |

**AI Benchmarks tab:**

| Panel | Tooltip text |
|-------|-------------|
| Top model | "The AI model with the highest ELO rating on the current leaderboard. ELO is a relative performance score where higher is better." |
| Total models tracked | "Number of AI models being tracked in benchmark comparisons. Includes models from multiple providers." |
| Avg ELO | "Average ELO score across all tracked models. Useful as a baseline to identify above-average and below-average performers." |
| ELO score range | "Difference between the highest and lowest ELO scores. A wide range indicates significant performance gaps between models." |
| ELO Trend (Top Models) | "ELO score evolution over time for the highest-performing models. Upward trends indicate improving model performance." |
| Top 10 Models by ELO | "Ranking of the 10 highest-performing AI models by ELO score. Use this to identify the best models for your use case." |

**Hardware Supply Chain Prices tab:**

| Panel | Tooltip text |
|-------|-------------|
| Semiconductor index | "Current semiconductor price index value. Tracks overall pricing trends in the semiconductor supply chain." |
| Memory index | "Current memory (DRAM/NAND) price index. Impacts storage and server costs directly." |
| Latest data point | "Date of the most recent price data ingested. If this date is old, the data source may need attention." |
| Semiconductor Price Trend | "Price index for semiconductors over time. Rising prices may indicate supply constraints affecting hardware procurement." |
| Memory Price Trend | "Memory component pricing over time. Useful for budgeting hardware refreshes and understanding cost trends." |
| Combined Trend | "Overlaid view of both semiconductor and memory price trends. Shows correlation between the two markets." |

### Rules for tooltips
- Tooltip text must be plain language. No jargon.
- Maximum 2-3 sentences.
- Must explain: what the metric is, what it means, and how to interpret it.
- Do NOT add tooltips to non-dashboard pages (articles, account, etc.).

## TASK 4: COMPACT SPACING

### Global padding adjustments
- AppShell main area: change `px-4 py-4` to `px-3 py-3`.
- DashboardPage root grid: change `gap-3` to `gap-2`.
- Panel.tsx: change `p-4` to `p-3`. Change header `mb-4` to `mb-2`.
- Tab buttons container: reduce `gap-2` to `gap-1.5`.

### Eliminate wasted vertical space
- Dashboard header panel (the one with title + last updated): reduce `py-3` to `py-2`.
- Remove any empty `<div>` spacers or unnecessary margin/padding between sections.
- KPI cards grid: change `gap-3` or `gap-4` to `gap-2`.

### Rules
- All gaps and padding changes must be consistent across all pages.
- Do not reduce padding below `p-2` for any interactive element.
- Do not change font sizes except where explicitly stated.

## TASK 5: AI BENCHMARKS VISUAL ENHANCEMENTS

### Top 3 model highlighting
In the "Top 10 Models by ELO" bar chart or table:
- Add a visual indicator for the top 3 models.
- If rendered as bars: color the top 3 bars with `bg-soc-accent` at full opacity, remaining bars at 40% opacity.
- If rendered as a table: add a badge `<span className="rounded-full bg-soc-accent/20 px-2 py-0.5 text-[10px] font-semibold text-soc-accent">TOP</span>` next to the model name for positions 1-3.

### Data freshness indicator
Find where the AI benchmarks data includes a date field (check the data returned by `getAIBenchmarksDashboard()` in `api.ts`). Add a small badge below the tab header or inside the header panel:

```tsx
{daysSinceUpdate > 7 && (
  <span className="rounded-full border border-soc-high/40 bg-soc-high/10 px-2.5 py-0.5 text-[11px] text-soc-high">
    Data may be outdated ({daysSinceUpdate}d ago)
  </span>
)}
```

If the benchmarks data does not include a timestamp field, add a "Last synced" text using the most recent `created_at` from the benchmark entries.

## CONSTRAINTS — READ CAREFULLY

1. **Do NOT modify any file outside `services/frontend/`.**
2. **Do NOT install any new npm package.** Use only React, TailwindCSS, and Recharts (already installed).
3. **Do NOT change routing structure** in App.tsx. Do not rename routes or remove pages.
4. **Do NOT modify** AuthContext.tsx, auth.ts, or api.ts (except reading api.ts to understand response shapes).
5. **Do NOT break** the chat sidebar, article feed, my-news page, login/register flow, or billing flow.
6. **Do NOT change** any API call signatures or response type handling.
7. **Do NOT add** comments like `// changed for theme` or `// updated padding`. Just make the change.
8. **Do NOT create** documentation files, README updates, or changelog entries.
9. **Build must pass.** Run `npm run build` inside `services/frontend/` and verify zero errors.
10. **TypeScript strict mode is ON.** All new code must be properly typed with no `any` types.

## OUTPUT FORMAT

After completing all tasks, provide:

### 1. Files modified (list)
```
path/to/file1.tsx
path/to/file2.css
...
```

### 2. Files created (list)
```
path/to/new/file.tsx
```

### 3. Summary of changes (one line per file)
```
index.css — Added 7 new CSS variables per theme for inputs, tables, charts, shadows
tailwind.config.js — Made shadow-panel theme-aware, added 3 new color utilities
AppShell.tsx — Reduced main area padding from p-4 to p-3
DashboardPage.tsx — Restructured grid to eliminate global scroll, updated chart colors, added tooltips
Panel.tsx — Reduced padding, added optional tooltip prop
...
```

### 4. Build verification
```
$ cd services/frontend && npm run build
# Paste the output showing success
```

Execute all 5 tasks in order. Do not skip any task. Do not partially implement any task.
