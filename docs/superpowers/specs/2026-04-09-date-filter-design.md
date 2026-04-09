# Date Filter — Design Spec

**Date:** 2026-04-09  
**Feature:** Custom date range filter for Org Stats dashboard  
**Status:** Approved

---

## Summary

Add a custom date range picker to the Org Stats page alongside the existing months filter. Both filters coexist and are mutually exclusive — only one is active at a time. No other pages are affected.

---

## UI & Interaction

### Layout

The filter bar in `OrgStatsViewer` gets two stacked sections:

**Top — Period pills (unchanged)**  
`1M · 2M · 3M · 6M · 12M`  
Clicking any pill activates that preset and clears the custom range.

**Bottom — Custom range (new)**  
Two `<input type="date">` fields (Start / End) + an **Apply** button.  
The inputs are always visible but dimmed when a month pill is active.  
Clicking Apply (with valid dates) activates custom mode and deselects all pills.

### Default State

On initial load: **12M pill selected**, custom inputs empty.

### Mutual Exclusivity

- Click a month pill → custom inputs clear, months mode active
- Click Apply (valid dates) → all pills deselected, custom mode active

### Validation (client-side)

- Both dates must be present before Apply is enabled
- Start date must be ≤ End date
- End date must not be in the future (capped at today)
- Inline error shown below the inputs on failure; cleared on next valid Apply or pill click

---

## API

### `GET /api/org-stats`

Accepts either param set (mutually exclusive):

| Mode | Query params | Example |
|------|-------------|---------|
| Months (existing) | `?months=N` | `?months=3` |
| Custom range (new) | `?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` | `?startDate=2025-01-01&endDate=2025-04-09` |

Invalid combinations (both or neither) return `400`.

### `GET /api/org-stats/count`

Same dual-param pattern:
- `?months=N` — existing YoY behaviour
- `?startDate=X&endDate=Y` — YoY = shift both dates back 365 days

---

## Backend (`app/api/org-stats/route.ts`)

### New URL builder

```ts
function buildPageUrlByDate(page: number, startDate: string, endDate: string): string
```

Passes `startDate` to the Drupal.org `views-filter[last_status_change]` field (exact date string instead of relative offset). End date passed as a second filter — exact parameter name to be confirmed against the Drupal.org Views API during implementation.

### New fetch function

```ts
async function _fetchOrgStatsByDate(startDate: string, endDate: string): Promise<OrgStatsResult>
```

Mirrors `_fetchOrgStats` using `buildPageUrlByDate`. Wrapped independently in `unstable_cache`:
- Cache key: `"${startDate}__${endDate}"`
- TTL: 1 hour
- Cache tag: `org-stats` (existing Refresh button invalidates both paths)

### `OrgStatsResult` additions

```ts
export interface OrgStatsResult {
  // existing
  months: number | null;       // null in custom mode
  periodLabel: string;
  totalCredits: number;
  totalWeightageCredits: number;
  projects: ProjectStat[];
  // new
  startDate?: string;          // populated in custom mode
  endDate?: string;            // populated in custom mode
}
```

### `GET` handler update

Reads `startDate` + `endDate` if present; falls back to `months`. Returns `400` if neither or both are provided.

---

## Component (`components/org-stats-viewer.tsx`)

### New state

```ts
type FilterMode = "months" | "custom";

const [filterMode, setFilterMode] = useState<FilterMode>("months");
const [customStart, setCustomStart] = useState("");
const [customEnd, setCustomEnd] = useState("");
const [dateError, setDateError] = useState("");
```

Existing `months` state (default `12`) is retained.

### Fetch logic

```ts
const url =
  filterMode === "months"
    ? `/api/org-stats?months=${months}`
    : `/api/org-stats?startDate=${customStart}&endDate=${customEnd}`;
```

YoY count fetch mirrors the same switch.

### Period label

- Months mode: `periodLabel` from API response (e.g. "Last 3 months")
- Custom mode: formatted client-side — `"Jan 1, 2025 – Apr 9, 2025"`

### Handlers

**Apply button:**
1. Validate: both filled, start ≤ end, end ≤ today
2. If invalid → set `dateError`, return early
3. If valid → clear `dateError`, set `filterMode = "custom"`, trigger fetch

**Month pill click:**
1. Set `months`, `filterMode = "months"`
2. Clear `customStart`, `customEnd`, `dateError`

---

## Scope

| File | Change |
|------|--------|
| `app/api/org-stats/route.ts` | Add `buildPageUrlByDate`, `_fetchOrgStatsByDate`, update `GET` handler, extend `OrgStatsResult` |
| `app/api/org-stats/count/route.ts` | Add `?startDate` + `?endDate` support, YoY shift for custom mode |
| `components/org-stats-viewer.tsx` | Add filter state, stacked UI, Apply handler, fetch URL switch |

**Not changed:** `contribution-viewer.tsx`, `members/page.tsx`, `app/api/contributions/route.ts`, `lib/*`

---

## Out of Scope

- Date filter on contributions or members pages
- Persisting the selected filter across page reloads (URL params, localStorage)
- Server-side rendering of the filter state
