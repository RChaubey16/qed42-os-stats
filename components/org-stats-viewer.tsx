"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  TrendingUp,
  ExternalLink,
  AlertCircle,
  BarChart2,
  Hash,
  Zap,
  RefreshCw,
  TrendingDown,
  Minus,
} from "lucide-react";
import type { OrgStatsResult, ProjectStat } from "@/app/api/org-stats/route";
import type { CreditCount } from "@/app/api/org-stats/count/route";
import { invalidateOrgStatsCache } from "@/app/actions";

// ─── Period config ────────────────────────────────────────────────────────────

const PERIODS: { months: number; label: string }[] = [
  { months: 1, label: "Last month" },
  { months: 2, label: "Last 2 months" },
  { months: 3, label: "Last 3 months" },
  { months: 6, label: "Last 6 months" },
  { months: 12, label: "Last 12 months" },
];

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function buildRangeLabel(months: number): string {
  const now = new Date();
  const endName = MONTH_NAMES[now.getMonth()];
  const endYear = now.getFullYear();

  if (months === 1) return `${endName} ${endYear}`;

  const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const startName = MONTH_NAMES[startDate.getMonth()];
  const startYear = startDate.getFullYear();

  return startYear === endYear
    ? `${startName} – ${endName} ${endYear}`
    : `${startName} ${startYear} – ${endName} ${endYear}`;
}

// ─── Sort types ───────────────────────────────────────────────────────────────

type SortMode = "credits" | "impact";

const SORT_OPTIONS: {
  mode: SortMode;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
}[] = [
  {
    mode: "credits",
    label: "By Credits",
    sublabel: "Raw contribution count",
    icon: <Hash className="size-3.5" />,
  },
  {
    mode: "impact",
    label: "By Impact",
    sublabel: "Credits × project reach",
    icon: <Zap className="size-3.5" />,
  },
];

// ─── Filter types ─────────────────────────────────────────────────────────────

type ActiveFilter =
  | { mode: "months"; months: number }
  | { mode: "custom"; startDate: string; endDate: string };

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatInstalls(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n > 0 ? String(n) : "—";
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function StatsSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="rounded-xl border border-gray-100 bg-white p-6">
        <div className="h-3 w-28 rounded bg-gray-100 mb-3" />
        <div className="h-12 w-36 rounded-lg bg-gray-100 mb-2" />
        <div className="h-3 w-48 rounded bg-gray-100" />
      </div>
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="h-4 w-6 rounded bg-gray-100 shrink-0" />
          <div className="h-4 flex-1 rounded bg-gray-100" />
          <div className="h-4 w-10 rounded bg-gray-100 shrink-0" />
        </div>
      ))}
    </div>
  );
}

// ─── Project row ──────────────────────────────────────────────────────────────

function ProjectRow({
  rank,
  proj,
  sortMode,
  totalCredits,
  maxBarValue,
}: {
  rank: number;
  proj: ProjectStat;
  sortMode: SortMode;
  totalCredits: number;
  maxBarValue: number;
}) {
  const creditPct = Math.round((proj.credits / totalCredits) * 100);
  const barValue = sortMode === "credits" ? proj.credits : proj.impactScore;
  const barPct =
    maxBarValue > 0 ? Math.round((barValue / maxBarValue) * 100) : 0;

  const rankClass =
    rank === 1
      ? "text-amber-500 font-bold"
      : rank === 2
        ? "text-slate-400 font-semibold"
        : rank === 3
          ? "text-orange-400 font-semibold"
          : "text-gray-300 font-medium";

  return (
    <div className="group flex items-center gap-3 sm:gap-4 py-2.5 border-b border-gray-50 last:border-0 hover:bg-gray-50/60 -mx-4 px-4 rounded-lg transition-colors">
      {/* Rank */}
      <span
        className={`w-6 text-right text-sm shrink-0 tabular-nums ${rankClass}`}
      >
        {rank}
      </span>

      {/* Name + bar */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <a
            href={proj.drupalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-gray-800 hover:text-blue-600 transition-colors truncate"
          >
            {proj.name}
          </a>
          <ExternalLink className="size-3 text-gray-300 group-hover:text-gray-400 shrink-0 hidden sm:block" />
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={[
              "h-full rounded-full transition-all duration-500",
              sortMode === "impact" ? "bg-violet-400" : "bg-blue-400",
            ].join(" ")}
            style={{ width: `${barPct}%` }}
          />
        </div>
      </div>

      {/* Metrics */}
      <div className="text-right shrink-0 flex flex-col items-end">
        {sortMode === "credits" ? (
          <>
            <span className="text-sm font-semibold text-gray-900 tabular-nums">
              {proj.credits}
              <span className="text-gray-400 font-normal"> issues</span>
            </span>
            <span className="text-xs text-blue-500 tabular-nums">
              {Math.round(proj.weightageCredits)} cr
              <span className="text-gray-300 font-normal"> (×{proj.creditWeight.toFixed(1)})</span>
            </span>
            <span className="text-xs text-gray-400">{creditPct}%</span>
          </>
        ) : (
          <>
            <span className="text-sm font-semibold text-violet-700 tabular-nums">
              {proj.impactScore.toFixed(1)}
            </span>
            <span className="text-xs text-gray-400">
              {proj.credits} issues · {Math.round(proj.weightageCredits)} cr · {formatInstalls(proj.installs)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ─── Year comparison card ─────────────────────────────────────────────────────

function YearComparisonCard({
  thisYear,
  prevYear,
}: {
  thisYear: CreditCount | null;
  prevYear: CreditCount | null;
}) {
  if (!thisYear || !prevYear) {
    // Skeleton
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm animate-pulse">
        <div className="h-3 w-40 rounded bg-gray-100 mb-4" />
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="h-3 w-24 rounded bg-gray-100" />
            <div className="h-8 w-20 rounded-lg bg-gray-100" />
            <div className="h-3 w-32 rounded bg-gray-100" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-24 rounded bg-gray-100" />
            <div className="h-8 w-20 rounded-lg bg-gray-100" />
            <div className="h-3 w-32 rounded bg-gray-100" />
          </div>
        </div>
      </div>
    );
  }

  const delta = thisYear.totalCredits - prevYear.totalCredits;
  const pct =
    prevYear.totalCredits > 0
      ? ((delta / prevYear.totalCredits) * 100).toFixed(1)
      : null;

  const isUp = delta > 0;
  const isFlat = delta === 0;

  const DeltaIcon = isFlat ? Minus : isUp ? TrendingUp : TrendingDown;
  const deltaColor = isFlat
    ? "text-gray-500"
    : isUp
      ? "text-emerald-600"
      : "text-red-500";
  const deltaBg = isFlat
    ? "bg-gray-50 border-gray-200"
    : isUp
      ? "bg-emerald-50 border-emerald-200"
      : "bg-red-50 border-red-200";

  // Bar widths — scale relative to the larger of the two
  const max = Math.max(thisYear.totalCredits, prevYear.totalCredits, 1);
  const thisBarPct = Math.round((thisYear.totalCredits / max) * 100);
  const prevBarPct = Math.round((prevYear.totalCredits / max) * 100);

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-5">
        Year over Year
      </p>

      <div className="grid grid-cols-2 gap-6">
        {/* This year */}
        <div>
          <p className="text-xs text-gray-400 mb-1">This year</p>
          <p className="text-3xl font-bold tracking-tight text-gray-900 tabular-nums">
            {thisYear.totalCredits.toLocaleString()}
          </p>
          <p className="text-xs text-gray-400 mt-1">{thisYear.periodLabel}</p>
          <div className="mt-3 h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-700"
              style={{ width: `${thisBarPct}%` }}
            />
          </div>
        </div>

        {/* Previous year */}
        <div>
          <p className="text-xs text-gray-400 mb-1">Previous year</p>
          <p className="text-3xl font-bold tracking-tight text-gray-500 tabular-nums">
            {prevYear.totalCredits.toLocaleString()}
          </p>
          <p className="text-xs text-gray-400 mt-1">{prevYear.periodLabel}</p>
          <div className="mt-3 h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gray-300 rounded-full transition-all duration-700"
              style={{ width: `${prevBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Delta badge */}
      <div
        className={`mt-5 inline-flex items-center gap-2 rounded-lg border px-3 py-2 ${deltaBg}`}
      >
        <DeltaIcon className={`size-4 shrink-0 ${deltaColor}`} />
        <span className={`text-sm font-semibold tabular-nums ${deltaColor}`}>
          {isFlat
            ? "No change"
            : `${isUp ? "+" : ""}${delta.toLocaleString()} credits`}
        </span>
        {pct !== null && !isFlat && (
          <span className={`text-xs ${deltaColor} opacity-75`}>
            ({isUp ? "+" : ""}
            {pct}% vs previous year)
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Main viewer ──────────────────────────────────────────────────────────────

export function OrgStatsViewer() {
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>({
    mode: "months",
    months: 12,
  });
  const [inputStart, setInputStart] = useState("");
  const [inputEnd, setInputEnd] = useState("");
  const [dateError, setDateError] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("credits");
  const [data, setData] = useState<OrgStatsResult | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  // Year-over-year comparison (always 12 vs 24 months)
  const [thisYear, setThisYear] = useState<CreditCount | null>(null);
  const [prevYear, setPrevYear] = useState<CreditCount | null>(null);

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

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await invalidateOrgStatsCache();
    await Promise.all([load(activeFilter), loadComparison()]);
    setRefreshing(false);
  }, [activeFilter, load, loadComparison]);

  useEffect(() => {
    load(activeFilter);
  }, [activeFilter, load]);

  useEffect(() => {
    loadComparison();
  }, [loadComparison]);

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

  // Client-side re-sort — no re-fetch needed
  const sortedProjects = useMemo(() => {
    if (!data) return [];
    return [...data.projects].sort((a, b) =>
      sortMode === "credits"
        ? b.credits - a.credits
        : b.impactScore - a.impactScore,
    );
  }, [data, sortMode]);

  const maxBarValue =
    sortMode === "credits"
      ? (sortedProjects[0]?.credits ?? 1)
      : (sortedProjects[0]?.impactScore ?? 1);

  return (
    <div className="flex flex-col gap-6">
      {/* Period tabs */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">
            Time period
          </p>
          <button
            onClick={handleRefresh}
            disabled={refreshing || status === "loading"}
            title="Invalidate cache and refetch"
            className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-500 hover:border-gray-300 hover:text-gray-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={["size-3.5", refreshing ? "animate-spin" : ""].join(
                " ",
              )}
            />
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => {
            const active =
              activeFilter.mode === "months" && activeFilter.months === p.months;
            return (
              <button
                key={p.months}
                onClick={() => handlePillClick(p.months)}
                disabled={status === "loading"}
                className={[
                  "flex flex-col items-start px-4 py-2.5 rounded-lg border text-left transition-all",
                  active
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50",
                  status === "loading" && !active ? "opacity-50" : "",
                ].join(" ")}
              >
                <span className="text-sm font-semibold">
                  {buildRangeLabel(p.months)}
                </span>
                <span className="text-xs opacity-75">{p.label}</span>
              </button>
            );
          })}
        </div>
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
      </div>

      {/* Loading */}
      {status === "loading" && <StatsSkeleton />}

      {/* Error */}
      {status === "error" && (
        <div
          role="alert"
          className="rounded-lg border border-red-100 bg-red-50 p-4 flex items-start gap-3"
        >
          <AlertCircle className="size-4 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-800">
              Failed to load stats
            </p>
            <p className="text-sm text-red-600 mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {status === "idle" && data && (
        <>
          {/* Hero — Total Credits */}
          <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-3">
                  Contributions in{" "}
                  <span className="font-semibold text-gray-600">
                    {data.periodLabel}
                  </span>
                </p>
                <div className="flex flex-wrap gap-6">
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Issues</p>
                    <p className="text-4xl font-bold tracking-tight text-gray-900 tabular-nums">
                      {data.totalCredits.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Weightage Credits</p>
                    <p className="text-4xl font-bold tracking-tight text-blue-600 tabular-nums">
                      {data.totalWeightageCredits.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
              <div className="size-12 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                <TrendingUp className="size-6 text-blue-500" />
              </div>
            </div>

            {/* Top 5 quick chips */}
            <div className="mt-4 flex flex-wrap gap-2">
              {data.projects.slice(0, 5).map((p) => (
                <span
                  key={p.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-100 bg-gray-50 px-3 py-1 text-xs text-gray-600"
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="text-gray-400">{p.credits}</span>
                </span>
              ))}
              {data.projects.length > 5 && (
                <span className="inline-flex items-center rounded-full border border-gray-100 bg-gray-50 px-3 py-1 text-xs text-gray-400">
                  +{data.projects.length - 5} more
                </span>
              )}
            </div>
          </div>

          {(activeFilter.mode === "custom" ||
            (activeFilter.mode === "months" && activeFilter.months === 12)) && (
            <>
              {/* Year-over-year comparison */}
              <YearComparisonCard thisYear={thisYear} prevYear={prevYear} />
            </>
          )}

          {/* Project breakdown */}
          <div className="rounded-xl border border-gray-100 bg-white shadow-sm">
            {/* Table header with sort toggle */}
            <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 mr-auto">
                <BarChart2 className="size-4 text-blue-500 shrink-0" />
                <h2 className="text-sm font-semibold text-gray-900">
                  Credits by Project
                </h2>
                <span className="text-xs text-gray-400">
                  {data.projects.length} project
                  {data.projects.length !== 1 ? "s" : ""}
                </span>
              </div>

              {/* Sort toggle */}
              <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 p-1">
                {SORT_OPTIONS.map((opt) => {
                  const active = sortMode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      onClick={() => setSortMode(opt.mode)}
                      title={opt.sublabel}
                      className={[
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                        active
                          ? opt.mode === "impact"
                            ? "bg-white text-violet-700 shadow-sm border border-violet-100"
                            : "bg-white text-blue-700 shadow-sm border border-blue-100"
                          : "text-gray-500 hover:text-gray-700",
                      ].join(" ")}
                    >
                      {opt.icon}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort explanation */}
            <div className="px-4 pt-2.5 pb-1 flex items-center gap-3 sm:gap-4">
              <span className="w-6 shrink-0" />
              <span className="flex-1 text-xs text-gray-400 font-medium uppercase tracking-wide">
                Project
              </span>
              <span className="shrink-0 text-xs text-gray-400 font-medium uppercase tracking-wide text-right">
                {sortMode === "credits" ? "Credits" : "Impact score"}
              </span>
            </div>

            {/* Impact mode explainer */}
            {sortMode === "impact" && (
              <div className="mx-4 mb-3 rounded-lg bg-violet-50 border border-violet-100 px-3 py-2 text-xs text-violet-700">
                <span className="font-semibold">Impact score</span> = credits ×
                log₁₀(active installs + 1). Projects with wider reach rank
                higher even with the same credit count.
              </div>
            )}

            {/* Rows */}
            <div className="px-4 pb-4">
              {sortedProjects.map((proj, i) => (
                <ProjectRow
                  key={proj.name}
                  rank={i + 1}
                  proj={proj}
                  sortMode={sortMode}
                  totalCredits={data.totalCredits}
                  maxBarValue={maxBarValue}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
