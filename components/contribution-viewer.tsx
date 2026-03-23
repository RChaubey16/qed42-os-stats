"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  Search,
  AlertCircle,
  Inbox,
  BarChart3,
  ChevronDown,
} from "lucide-react";
import {
  ContributionCard,
  type ContributionRecord,
} from "@/components/contribution-card";

// ─── JSON:API normaliser ──────────────────────────────────────────────────────

function normalizeJsonApiRecord(
  item: Record<string, unknown>
): ContributionRecord {
  const attrs = (item.attributes ?? {}) as Record<string, unknown>;

  const pathAlias = (attrs.path as Record<string, unknown> | null)?.alias;
  const selfLink = (item.links as Record<string, unknown> | null)?.self as
    | { href?: string }
    | undefined;
  const url = pathAlias
    ? `https://drupal.org${pathAlias}`
    : selfLink?.href ?? undefined;

  const sourceLink = attrs.field_source_link as
    | { uri?: string; title?: string }
    | null;

  return {
    title: attrs.title,
    created: attrs.created,
    changed: attrs.changed,
    project: attrs.field_project_name,
    type:
      attrs.field_contribution_type ??
      String(item.type ?? "contribution_record")
        .replace("node--", "")
        .replace(/_/g, " "),
    url,
    source_url: sourceLink?.uri,
    status: attrs.status ? "Published" : "Draft",
    node_id: attrs.drupal_internal__nid,
    last_changed: attrs.field_last_status_change ?? attrs.changed,
    is_draft: attrs.field_draft,
  };
}

// ─── Types ───────────────────────────────────────────────────────────────────

type MonthFilter = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "11" | "12" | "16" | "24";
type ProjectFilter = "all" | "ai" | "drupal";

interface FetchState {
  status: "idle" | "loading" | "success" | "error";
  data: ContributionRecord[];
  errorMessage?: string;
}

// ─── Select wrapper ───────────────────────────────────────────────────────────

function NativeSelect({
  value,
  onChange,
  "aria-label": ariaLabel,
  className = "",
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  "aria-label"?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className="h-10 w-full appearance-none rounded-lg border border-gray-200 bg-white pl-3 pr-9 text-sm text-gray-900 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors cursor-pointer"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
    </div>
  );
}

// ─── Skeleton loader ──────────────────────────────────────────────────────────

function ContributionSkeleton() {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-5 border-l-4 border-l-gray-200">
      <div className="flex justify-between gap-3 mb-3">
        <div className="h-4 flex-1 max-w-[75%] rounded-md bg-gray-100 animate-pulse" />
        <div className="size-4 shrink-0 rounded-md bg-gray-100 animate-pulse" />
      </div>
      <div className="h-5 w-24 rounded-full bg-gray-100 animate-pulse mb-4" />
      <div className="flex flex-col gap-2">
        <div className="h-3 w-40 rounded-md bg-gray-100 animate-pulse" />
        <div className="h-3 w-56 rounded-md bg-gray-100 animate-pulse" />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ContributionViewer() {
  const [username, setUsername] = useState("");
  const [months, setMonths] = useState<MonthFilter>("12");
  const [project, setProject] = useState<ProjectFilter>("all");
  const [validationError, setValidationError] = useState("");
  const [lastFetchedUsername, setLastFetchedUsername] = useState("");
  const [fetchState, setFetchState] = useState<FetchState>({
    status: "idle",
    data: [],
  });

  const abortRef = useRef<AbortController | null>(null);

  const fetchContributions = useCallback(
    async (user: string, period: MonthFilter, proj: ProjectFilter) => {
      if (!user.trim()) {
        setValidationError("Please enter a Drupal username.");
        return;
      }

      setValidationError("");
      abortRef.current?.abort();
      abortRef.current = new AbortController();

      setFetchState({ status: "loading", data: [] });
      setLastFetchedUsername(user.trim());

      const params = new URLSearchParams({ username: user.trim(), months: period });
      if (proj !== "all") params.set("machine_name", proj);

      try {
        const res = await fetch(`/api/contributions?${params.toString()}`, {
          signal: abortRef.current.signal,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(
            (err as { error?: string }).error ?? `Request failed (${res.status})`
          );
        }

        const json = await res.json();
        const rawList: unknown[] = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : [];

        const records: ContributionRecord[] = rawList.map((item) =>
          normalizeJsonApiRecord(item as Record<string, unknown>)
        );

        setFetchState({ status: "success", data: records });
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setFetchState({
          status: "error",
          data: [],
          errorMessage:
            err instanceof Error ? err.message : "An unexpected error occurred.",
        });
      }
    },
    []
  );

  useEffect(() => {
    if (fetchState.status !== "idle" && lastFetchedUsername) {
      fetchContributions(lastFetchedUsername, months, project);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months, project]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchContributions(username, months, project);
  };

  const { status, data, errorMessage } = fetchState;

  return (
    <div className="flex flex-col gap-8 w-full">
      {/* Search form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
        noValidate
      >
        <p className="text-sm font-medium text-gray-700 mb-4">
          Enter a Drupal.org username to explore their contribution history.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          {/* Username */}
          <div className="flex flex-col gap-1.5 flex-1">
            <input
              id="username"
              type="text"
              placeholder="e.g. webchick"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (validationError) setValidationError("");
              }}
              aria-label="Drupal username"
              aria-invalid={!!validationError}
              aria-describedby={validationError ? "username-error" : undefined}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-colors"
              autoComplete="off"
              spellCheck={false}
            />
            {validationError && (
              <p
                id="username-error"
                role="alert"
                className="flex items-center gap-1 text-xs text-red-500"
              >
                <AlertCircle className="size-3 shrink-0" />
                {validationError}
              </p>
            )}
          </div>

          {/* Period */}
          <NativeSelect
            value={months}
            onChange={(v) => setMonths(v as MonthFilter)}
            aria-label="Contribution history period"
            className="w-full sm:w-44"
          >
            {(["1","2","3","4","5","6","7","8","9","10","11","12","16","24"] as const).map((m) => (
              <option key={m} value={m}>
                Last {m} month{m === "1" ? "" : "s"}
              </option>
            ))}
          </NativeSelect>

          {/* Project */}
          <NativeSelect
            value={project}
            onChange={(v) => setProject(v as ProjectFilter)}
            aria-label="Project"
            className="w-full sm:w-40"
          >
            <option value="all">All projects</option>
            <option value="ai">AI</option>
            <option value="drupal">Drupal</option>
          </NativeSelect>

          {/* Submit */}
          <button
            type="submit"
            disabled={status === "loading"}
            className="h-10 px-5 rounded-lg bg-blue-600 text-white text-sm font-medium flex items-center justify-center gap-2 shrink-0 hover:bg-blue-700 active:bg-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {status === "loading" ? (
              <>
                <span className="size-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                Fetching…
              </>
            ) : (
              <>
                <Search className="size-3.5" />
                Search
              </>
            )}
          </button>
        </div>
      </form>

      {/* Loading */}
      {status === "loading" && (
        <section aria-label="Loading contributions" aria-busy="true">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <ContributionSkeleton key={i} />
            ))}
          </div>
        </section>
      )}

      {/* Error */}
      {status === "error" && (
        <div role="alert" className="rounded-lg border border-red-100 bg-red-50 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-red-800">
                Failed to load contributions
              </p>
              <p className="mt-0.5 text-sm text-red-600">{errorMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Empty */}
      {status === "success" && data.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Inbox className="size-10 text-gray-300" />
          <p className="text-sm text-gray-500">
            No contributions found for "{lastFetchedUsername}" in the last{" "}
            {months} month{months === "1" ? "" : "s"}.
          </p>
          <p className="text-xs text-gray-400">
            Try a different username or extend the time range.
          </p>
        </div>
      )}

      {/* Results */}
      {status === "success" && data.length > 0 && (
        <section aria-label="Contribution records">
          {/* Stats bar */}
          <div className="mb-5 flex items-center gap-2 text-sm">
            <BarChart3 className="size-4 text-blue-500" />
            <span className="font-semibold text-gray-900">{data.length}</span>
            <span className="text-gray-500">
              contribution{data.length !== 1 ? "s" : ""} for
            </span>
            <span className="font-medium text-gray-700">{lastFetchedUsername}</span>
            <span className="text-gray-300">·</span>
            <span className="text-gray-400">
              last {months} month{months === "1" ? "" : "s"}
            </span>
          </div>

          {/* Cards grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.map((record, i) => (
              <ContributionCard key={i} record={record} index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
