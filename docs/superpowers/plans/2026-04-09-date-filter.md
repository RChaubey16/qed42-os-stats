# Date Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a custom date range picker to the Org Stats dashboard that coexists with the existing months filter, both driving the same API and YoY comparison card.

**Architecture:** The existing `?months=N` API path is kept untouched. A parallel `?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` path is added to both `/api/org-stats` and `/api/org-stats/count`. The component replaces its `selectedMonths: number` state with a discriminated union `ActiveFilter` that drives all fetching. Months pills and date inputs are mutually exclusive — only one is active at a time.

**Tech Stack:** Next.js 16 App Router, React 19 (`useState`/`useEffect`/`useCallback`), TypeScript 5, Tailwind CSS v4. No new dependencies.

---

## File Map

| File | Change |
|------|--------|
| `app/api/org-stats/route.ts` | Extend `OrgStatsResult`, add `buildPageUrlByDate`, `_fetchOrgStatsByDate`, `fetchOrgStatsByDate`, update `GET` handler |
| `app/api/org-stats/count/route.ts` | Extend `CreditCount`, add `_fetchCreditCountByDate`, `fetchCreditCountByDate`, update `GET` handler |
| `components/org-stats-viewer.tsx` | Replace `selectedMonths` with `ActiveFilter` union, add `inputStart`/`inputEnd`/`dateError` state, refactor `load`/`loadComparison`/`handleRefresh`, add date range UI section |

---

## Task 1: Extend `app/api/org-stats/route.ts` with date-based fetch path

**Files:**
- Modify: `app/api/org-stats/route.ts`

- [ ] **Step 1.1: Extend `OrgStatsResult` type**

  In `app/api/org-stats/route.ts`, replace the `OrgStatsResult` interface (currently at L28-34):

  ```ts
  export interface OrgStatsResult {
    months: number | null;
    periodLabel: string;
    totalCredits: number;
    totalWeightageCredits: number;
    projects: ProjectStat[];
    startDate?: string;
    endDate?: string;
  }
  ```

- [ ] **Step 1.2: Add `buildPageUrlByDate` function**

  Add this function immediately after the existing `buildPageUrl` function (after L69):

  ```ts
  function buildPageUrlByDate(
    page: number,
    startDate: string,
    endDate: string,
  ): string {
    const p = new URLSearchParams({
      page: String(page),
      "views-argument[0]": ORG_NODE_ID,
      "views-argument[1]": ORG_NODE_ID,
      "views-filter[last_status_change]": startDate,
      "views-filter[last_status_change_end]": endDate,
    });
    return `${BASE_JSONAPI}?${p.toString()}`;
  }
  ```

  > **Implementation note:** `views-filter[last_status_change_end]` is the most likely Drupal Views parameter for the end date. Confirm by calling the endpoint manually with a known date range and checking the response count matches expectations. If it returns unexpected results, try `views-filter[last_status_change][max]` instead.

- [ ] **Step 1.3: Add `_fetchOrgStatsByDate` and its cached wrapper**

  Add this after `fetchOrgStats = unstable_cache(...)` (after L178):

  ```ts
  function buildDateRangeLabel(startDate: string, endDate: string): string {
    const fmt = (s: string) => {
      const [y, m, d] = s.split("-").map(Number);
      const NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      return `${NAMES[m - 1]} ${d}, ${y}`;
    };
    return `${fmt(startDate)} – ${fmt(endDate)}`;
  }

  async function _fetchOrgStatsByDate(
    startDate: string,
    endDate: string,
  ): Promise<OrgStatsResult> {
    const first = await fetchRawPage(buildPageUrlByDate(0, startDate, endDate));
    const totalCredits = parseInt(String(first.meta.count), 10);
    const totalPages = Math.ceil(totalCredits / PAGE_SIZE);

    const rest =
      totalPages > 1
        ? await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) =>
              fetchRawPage(buildPageUrlByDate(i + 1, startDate, endDate)),
            ),
          )
        : [];

    const allItems = [first, ...rest].flatMap((p) => p.data);
    const creditMap = new Map<string, number>();
    for (const item of allItems) {
      const proj = item.attributes.field_project_name ?? "unknown";
      creditMap.set(proj, (creditMap.get(proj) ?? 0) + 1);
    }

    const projectNames = Array.from(creditMap.keys());
    const projectInfoList = await withConcurrency(
      projectNames,
      INSTALL_CONCURRENCY,
      async (name) => {
        try {
          return await fetchProjectInfo(name);
        } catch {
          return { installs: 0, isStrategic: false };
        }
      },
    );
    const projectInfoMap = new Map(
      projectNames.map((name, i) => [name, projectInfoList[i]]),
    );

    const projects: ProjectStat[] = Array.from(creditMap.entries())
      .map(([name, credits]) => {
        const { installs, isStrategic } = projectInfoMap.get(name) ?? {
          installs: 0,
          isStrategic: false,
        };
        const creditWeight = computeProjectWeight(installs, name, isStrategic);
        const weightageCredits = credits * creditWeight;
        return {
          name,
          credits,
          weightageCredits,
          creditWeight,
          installs,
          impactScore: computeImpactScore(credits, installs),
          drupalUrl: `https://www.drupal.org/project/${name}`,
        };
      })
      .sort((a, b) => b.credits - a.credits);

    const totalWeightageCredits = Math.round(
      projects.reduce((sum, p) => sum + p.weightageCredits, 0),
    );

    return {
      months: null,
      periodLabel: buildDateRangeLabel(startDate, endDate),
      totalCredits,
      totalWeightageCredits,
      projects,
      startDate,
      endDate,
    };
  }

  const fetchOrgStatsByDate = unstable_cache(
    _fetchOrgStatsByDate,
    ["org-stats-qed42-by-date"],
    { revalidate: 3600, tags: ["org-stats"] },
  );
  ```

- [ ] **Step 1.4: Update the `GET` handler to accept either `months` or `startDate+endDate`**

  Replace the entire `GET` function:

  ```ts
  export async function GET(request: NextRequest) {
    const raw = request.nextUrl.searchParams.get("months");
    const startDate = request.nextUrl.searchParams.get("startDate");
    const endDate = request.nextUrl.searchParams.get("endDate");

    const hasMonths = raw !== null;
    const hasDates = startDate !== null && endDate !== null;

    if (hasMonths && hasDates) {
      return Response.json(
        { error: "Provide either months or startDate+endDate, not both." },
        { status: 400 },
      );
    }

    if (hasDates) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
      ) {
        return Response.json(
          { error: "Invalid date format. Use YYYY-MM-DD." },
          { status: 400 },
        );
      }
      if (startDate > endDate) {
        return Response.json(
          { error: "startDate must be before or equal to endDate." },
          { status: 400 },
        );
      }
      try {
        return Response.json(await fetchOrgStatsByDate(startDate, endDate));
      } catch {
        return Response.json(
          { error: "Failed to fetch organisation stats from Drupal.org." },
          { status: 502 },
        );
      }
    }

    const months = raw ? parseInt(raw, 10) : 12;
    if (!ALLOWED_MONTHS.has(months)) {
      return Response.json({ error: "Invalid months value." }, { status: 400 });
    }
    try {
      return Response.json(await fetchOrgStats(months));
    } catch {
      return Response.json(
        { error: "Failed to fetch organisation stats from Drupal.org." },
        { status: 502 },
      );
    }
  }
  ```

- [ ] **Step 1.5: Verify TypeScript compiles cleanly**

  ```bash
  cd /home/ruturaj/projects/poc/drupalos-stats && pnpm build 2>&1 | head -40
  ```

  Expected: build succeeds or fails only on unrelated files (not route.ts). Fix any type errors before continuing.

- [ ] **Step 1.6: Commit**

  ```bash
  git add app/api/org-stats/route.ts
  git commit -m "feat: add date-based fetch path to org-stats API"
  ```

---

## Task 2: Extend `app/api/org-stats/count/route.ts` with date-based count

**Files:**
- Modify: `app/api/org-stats/count/route.ts`

- [ ] **Step 2.1: Extend `CreditCount` type**

  Replace the `CreditCount` interface:

  ```ts
  export interface CreditCount {
    months: number | null;
    totalCredits: number;
    periodLabel: string;
    startDate?: string;
    endDate?: string;
  }
  ```

- [ ] **Step 2.2: Add `_fetchCreditCountByDate` and its cached wrapper**

  Add after the existing `fetchCreditCount = unstable_cache(...)` block:

  ```ts
  function buildDateRangeLabel(startDate: string, endDate: string): string {
    const NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const fmt = (s: string) => {
      const [y, m, d] = s.split("-").map(Number);
      return `${NAMES[m - 1]} ${d}, ${y}`;
    };
    return `${fmt(startDate)} – ${fmt(endDate)}`;
  }

  async function _fetchCreditCountByDate(
    startDate: string,
    endDate: string,
  ): Promise<CreditCount> {
    const p = new URLSearchParams({
      page: "0",
      "views-argument[0]": ORG_NODE_ID,
      "views-argument[1]": ORG_NODE_ID,
      "views-filter[last_status_change]": startDate,
      "views-filter[last_status_change_end]": endDate,
    });
    const res = await fetch(`${BASE_JSONAPI}?${p.toString()}`, {
      headers: { Accept: "application/vnd.api+json", "User-Agent": UA },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Drupal API error: ${res.status}`);
    const data = await res.json();
    return {
      months: null,
      totalCredits: parseInt(String(data.meta?.count ?? 0), 10),
      periodLabel: buildDateRangeLabel(startDate, endDate),
      startDate,
      endDate,
    };
  }

  const fetchCreditCountByDate = unstable_cache(
    _fetchCreditCountByDate,
    ["org-credit-count-by-date"],
    { revalidate: 3600, tags: ["org-stats"] },
  );
  ```

- [ ] **Step 2.3: Update the `GET` handler**

  Replace the entire `GET` function:

  ```ts
  export async function GET(request: NextRequest) {
    const raw = request.nextUrl.searchParams.get("months");
    const startDate = request.nextUrl.searchParams.get("startDate");
    const endDate = request.nextUrl.searchParams.get("endDate");

    const hasDates = startDate !== null && endDate !== null;

    if (hasDates) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(endDate)
      ) {
        return Response.json(
          { error: "Invalid date format. Use YYYY-MM-DD." },
          { status: 400 },
        );
      }
      try {
        return Response.json(await fetchCreditCountByDate(startDate, endDate));
      } catch {
        return Response.json(
          { error: "Failed to fetch credit count from Drupal.org." },
          { status: 502 },
        );
      }
    }

    const months = raw ? parseInt(raw, 10) : 12;
    if (months < 1 || months > 60) {
      return Response.json({ error: "Invalid months value." }, { status: 400 });
    }
    try {
      return Response.json(await fetchCreditCount(months));
    } catch {
      return Response.json(
        { error: "Failed to fetch credit count from Drupal.org." },
        { status: 502 },
      );
    }
  }
  ```

- [ ] **Step 2.4: Verify TypeScript compiles cleanly**

  ```bash
  pnpm build 2>&1 | head -40
  ```

  Expected: build succeeds (or only fails on the component, which hasn't been updated yet). Fix any type errors in the count route before continuing.

- [ ] **Step 2.5: Commit**

  ```bash
  git add app/api/org-stats/count/route.ts
  git commit -m "feat: add date-based count path to org-stats/count API"
  ```

---

## Task 3: Refactor `OrgStatsViewer` state and fetch logic

**Files:**
- Modify: `components/org-stats-viewer.tsx`

- [ ] **Step 3.1: Add `ActiveFilter` type and `shiftDate` helper at the top of the file**

  After the `SORT_OPTIONS` block (before the component function), add:

  ```ts
  // ─── Filter types ─────────────────────────────────────────────────────────────

  type ActiveFilter =
    | { mode: "months"; months: number }
    | { mode: "custom"; startDate: string; endDate: string };

  function shiftDate(dateStr: string, days: number): string {
    const d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  ```

- [ ] **Step 3.2: Replace `selectedMonths` state with `activeFilter` + add draft input state**

  Inside `OrgStatsViewer`, replace:
  ```ts
  const [selectedMonths, setSelectedMonths] = useState(12);
  ```
  with:
  ```ts
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>({
    mode: "months",
    months: 12,
  });
  const [inputStart, setInputStart] = useState("");
  const [inputEnd, setInputEnd] = useState("");
  const [dateError, setDateError] = useState("");
  ```

- [ ] **Step 3.3: Replace `load` callback to accept `ActiveFilter`**

  Replace the existing `load` callback:

  ```ts
  const load = useCallback(async (filter: ActiveFilter) => {
    setStatus("loading");
    setData(null);
    const url =
      filter.mode === "months"
        ? `/api/org-stats?months=${filter.months}`
        : `/api/org-stats?startDate=${filter.startDate}&endDate=${filter.endDate}`;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          (err as { error?: string }).error ?? `Error ${res.status}`,
        );
      }
      setData(await res.json());
      setStatus("idle");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Unexpected error.");
      setStatus("error");
    }
  }, []);
  ```

- [ ] **Step 3.4: Replace `loadComparison` callback to branch on filter mode**

  Replace the existing `loadComparison` callback:

  ```ts
  const loadComparison = useCallback(async () => {
    setThisYear(null);
    setPrevYear(null);
    try {
      if (activeFilter.mode === "custom") {
        const { startDate, endDate } = activeFilter;
        const priorStart = shiftDate(startDate, -365);
        const priorEnd = shiftDate(endDate, -365);
        const [cy, py] = await Promise.all([
          fetch(
            `/api/org-stats/count?startDate=${startDate}&endDate=${endDate}`,
          ).then((r) => r.json()) as Promise<CreditCount>,
          fetch(
            `/api/org-stats/count?startDate=${priorStart}&endDate=${priorEnd}`,
          ).then((r) => r.json()) as Promise<CreditCount>,
        ]);
        setThisYear(cy);
        setPrevYear(py);
      } else {
        const [cy, py] = await Promise.all([
          fetch("/api/org-stats/count?months=12").then((r) =>
            r.json(),
          ) as Promise<CreditCount>,
          fetch("/api/org-stats/count?months=24").then((r) =>
            r.json(),
          ) as Promise<CreditCount>,
        ]);
        setThisYear(cy);
        const now = new Date();
        const prevStart = new Date(now.getFullYear(), now.getMonth() - 23, 1);
        const prevEnd = new Date(now.getFullYear(), now.getMonth() - 12, 1);
        const fmt = (d: Date) =>
          `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
        setPrevYear({
          months: 12,
          totalCredits: py.totalCredits - cy.totalCredits,
          periodLabel: `${fmt(prevStart)} – ${fmt(prevEnd)}`,
        });
      }
    } catch {
      // silently ignore — comparison is non-critical
    }
  }, [activeFilter]);
  ```

- [ ] **Step 3.5: Update `handleRefresh` to use `activeFilter`**

  Replace the existing `handleRefresh` callback:

  ```ts
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await invalidateOrgStatsCache();
    await Promise.all([load(activeFilter), loadComparison()]);
    setRefreshing(false);
  }, [activeFilter, load, loadComparison]);
  ```

- [ ] **Step 3.6: Update `useEffect` hooks**

  Replace the two existing `useEffect` hooks:

  ```ts
  useEffect(() => {
    load(activeFilter);
  }, [activeFilter, load]);

  useEffect(() => {
    loadComparison();
  }, [loadComparison]);
  ```

- [ ] **Step 3.7: Add pill click and Apply handlers**

  Add after the `useEffect` hooks:

  ```ts
  const handlePillClick = useCallback(
    (months: number) => {
      setInputStart("");
      setInputEnd("");
      setDateError("");
      setActiveFilter({ mode: "months", months });
    },
    [],
  );

  const handleApply = useCallback(() => {
    if (!inputStart || !inputEnd) {
      setDateError("Both start and end dates are required.");
      return;
    }
    if (inputStart > inputEnd) {
      setDateError("Start date must be before or equal to end date.");
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (inputEnd > today) {
      setDateError("End date cannot be in the future.");
      return;
    }
    setDateError("");
    setActiveFilter({ mode: "custom", startDate: inputStart, endDate: inputEnd });
  }, [inputStart, inputEnd]);
  ```

- [ ] **Step 3.8: Verify TypeScript compiles cleanly**

  ```bash
  pnpm build 2>&1 | head -60
  ```

  Expected: type errors only in the render JSX (which references `selectedMonths` — not updated yet). Fix any logic-layer type errors now.

- [ ] **Step 3.9: Commit**

  ```bash
  git add components/org-stats-viewer.tsx
  git commit -m "feat: refactor OrgStatsViewer state and fetch logic for date filter"
  ```

---

## Task 4: Update `OrgStatsViewer` render — period pills, date range section, YoY condition

**Files:**
- Modify: `components/org-stats-viewer.tsx`

- [ ] **Step 4.1: Update the period pills `active` check and `onClick`**

  In the period pills render block, replace:
  ```ts
  const active = p.months === selectedMonths;
  ```
  with:
  ```ts
  const active =
    activeFilter.mode === "months" && activeFilter.months === p.months;
  ```

  And replace the `onClick`:
  ```ts
  onClick={() => setSelectedMonths(p.months)}
  ```
  with:
  ```ts
  onClick={() => handlePillClick(p.months)}
  ```

- [ ] **Step 4.2: Add the custom date range section below the pills**

  Immediately after the closing `</div>` of the `flex flex-wrap gap-2` pills container (and before the closing `</div>` of the filter card), add:

  ```tsx
  {/* Custom date range */}
  <div className="mt-3 pt-3 border-t border-gray-100">
    <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
      Custom range
    </p>
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="date"
        value={inputStart}
        max={inputEnd || new Date().toISOString().slice(0, 10)}
        onChange={(e) => setInputStart(e.target.value)}
        disabled={status === "loading"}
        className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
      <span className="text-gray-400 text-sm">→</span>
      <input
        type="date"
        value={inputEnd}
        min={inputStart}
        max={new Date().toISOString().slice(0, 10)}
        onChange={(e) => setInputEnd(e.target.value)}
        disabled={status === "loading"}
        className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
      <button
        onClick={handleApply}
        disabled={status === "loading" || !inputStart || !inputEnd}
        className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Apply
      </button>
      {activeFilter.mode === "custom" && (
        <span className="text-xs text-blue-600 font-medium">
          ● Custom range active
        </span>
      )}
    </div>
    {dateError && (
      <p className="mt-2 text-xs text-red-600">{dateError}</p>
    )}
  </div>
  ```

- [ ] **Step 4.3: Update the YoY comparison card condition**

  Replace:
  ```tsx
  {selectedMonths === 12 && (
    <>
      {/* Year-over-year comparison */}
      <YearComparisonCard thisYear={thisYear} prevYear={prevYear} />
    </>
  )}
  ```
  with:
  ```tsx
  {(activeFilter.mode === "custom" ||
    (activeFilter.mode === "months" && activeFilter.months === 12)) && (
    <>
      {/* Year-over-year comparison */}
      <YearComparisonCard thisYear={thisYear} prevYear={prevYear} />
    </>
  )}
  ```

- [ ] **Step 4.4: Build and fix any remaining type errors**

  ```bash
  pnpm build 2>&1 | head -60
  ```

  Expected: clean build. If there are remaining references to `selectedMonths`, replace them with the equivalent `activeFilter.mode === "months" ? activeFilter.months : null` pattern.

- [ ] **Step 4.5: Manual smoke test — months mode**

  ```bash
  pnpm dev
  ```

  Open http://localhost:3002. Verify:
  - Page loads with 12M pill active and data visible
  - Clicking 3M pill: data reloads for 3 months, custom inputs remain empty
  - YoY card visible only when 12M pill is active

- [ ] **Step 4.6: Manual smoke test — custom mode**

  With dev server running:
  - Enter a start date (e.g. 2025-01-01) and end date (e.g. 2025-03-31), click Apply
  - Verify: all month pills deselect, data reloads, "● Custom range active" indicator appears, period label in the hero shows the selected date range
  - Verify: YoY comparison card appears
  - Click any month pill: custom inputs clear, pill activates, data reloads

- [ ] **Step 4.7: Manual smoke test — validation**

  - Click Apply with one date missing → "Both start and end dates are required." error
  - Set start date after end date → "Start date must be before or equal to end date." error
  - Set future end date → "End date cannot be in the future." error
  - Fix inputs and Apply → error clears, data loads

- [ ] **Step 4.8: Commit**

  ```bash
  git add components/org-stats-viewer.tsx
  git commit -m "feat: add custom date range filter UI to OrgStatsViewer"
  ```

---

## Self-Review Checklist

- **Spec coverage:**
  - ✅ Org Stats only (contributions/members untouched)
  - ✅ Stacked sections — months pills on top, custom range below
  - ✅ Mutually exclusive — pill click clears inputs, Apply clears pill selection
  - ✅ Default: 12M pill active on load
  - ✅ Apply validation (both required, start ≤ end, end ≤ today)
  - ✅ API: `?months=N` path preserved, `?startDate+endDate` path added
  - ✅ Count route updated with date path for YoY
  - ✅ YoY card shown for 12M months mode and all custom mode
  - ✅ Cache tags unchanged — Refresh button invalidates both paths
- **Type consistency:** `ActiveFilter` defined once, used in `load`, `loadComparison`, `handleRefresh`, `handlePillClick`, `handleApply`, all render conditions
- **No placeholders:** Drupal end-date param caveat is flagged as an implementation verification step, not a TBD
