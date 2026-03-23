import { ExternalLink, Calendar, Folder, Tag } from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ContributionRecord {
  [key: string]: unknown;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function pick(record: ContributionRecord, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const val = record[key];
    if (val !== null && val !== undefined && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return undefined;
}

function formatDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const ts = Number(raw);
  const date = !isNaN(ts) && ts > 0 ? new Date(ts * 1000) : new Date(raw);
  if (isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function typeAccentClass(type: string | undefined): string {
  if (!type) return "border-l-slate-300";
  const t = type.toLowerCase();
  if (t.includes("code") || t.includes("patch") || t.includes("commit"))
    return "border-l-sky-400";
  if (t.includes("doc") || t.includes("manual"))
    return "border-l-emerald-400";
  if (t.includes("translat") || t.includes("locale"))
    return "border-l-amber-400";
  if (t.includes("design") || t.includes("ux"))
    return "border-l-violet-400";
  if (t.includes("mentor") || t.includes("event"))
    return "border-l-rose-400";
  return "border-l-slate-300";
}

function extraFields(
  record: ContributionRecord,
  usedKeys: string[]
): Array<[string, string]> {
  const skip = new Set([
    ...usedKeys,
    "nid", "vid", "changed", "status", "promote", "sticky", "uuid",
  ]);
  return Object.entries(record)
    .filter(
      ([k, v]) =>
        !skip.has(k) &&
        v !== null &&
        v !== undefined &&
        String(v).trim() !== "" &&
        typeof v !== "object"
    )
    .map(([k, v]) => [
      k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      String(v),
    ]);
}

// ─── Component ───────────────────────────────────────────────────────────────

interface ContributionCardProps {
  record: ContributionRecord;
  index: number;
}

export function ContributionCard({ record, index }: ContributionCardProps) {
  const title = pick(record, "title", "node_title", "issue_title", "label");
  const type  = pick(record, "type", "contribution_type", "field_contribution_type");
  const date  = formatDate(pick(record, "created", "date", "field_date", "timestamp"));
  const project = pick(record, "project", "project_name", "field_project_name");
  const url   = pick(record, "url", "source_url", "path", "link", "href");

  const usedKeys = [
    "title", "node_title", "issue_title", "label",
    "type", "contribution_type", "field_contribution_type",
    "created", "date", "field_date", "timestamp",
    "changed", "last_changed", "field_last_status_change",
    "project", "project_name", "field_project_name",
    "url", "source_url", "path", "link", "href",
    "is_draft", "field_draft",
  ];

  const extras = extraFields(record, usedKeys).slice(0, 4);

  return (
    <div
      className={`contribution-card rounded-xl border border-gray-100 bg-white border-l-4 hover:shadow-md transition-shadow duration-200 ${typeAccentClass(type)}`}
      style={{ animationDelay: `${index * 30}ms` }}
    >
      {/* Header */}
      <div className="p-5 pb-3">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="text-sm font-semibold text-gray-900 leading-snug line-clamp-2 flex-1">
            {title ?? "Untitled Contribution"}
          </h3>
          {url && (
            <a
              href={url.startsWith("http") ? url : `https://drupal.org${url}`}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-gray-300 hover:text-blue-500 transition-colors mt-0.5"
              aria-label="Open contribution on Drupal.org"
            >
              <ExternalLink className="size-4" />
            </a>
          )}
        </div>

        {type && (
          <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-500">
            {type}
          </span>
        )}
      </div>

      {/* Metadata */}
      {(project || extras.length > 0) && (
        <div className="px-5 pb-4 flex flex-col gap-2">
          {project && (
            <div className="flex items-center gap-1.5 text-xs text-gray-400">
              <Folder className="size-3 shrink-0" />
              <span className="truncate">{project}</span>
            </div>
          )}
          {extras.map(([label, value]) => (
            <div key={label} className="flex gap-2 text-xs">
              <span className="text-gray-400 shrink-0 w-28 truncate flex items-center gap-1">
                <Tag className="size-2.5 shrink-0" />
                {label}
              </span>
              <span className="text-gray-600 truncate">{value}</span>
            </div>
          ))}
        </div>
      )}

      {/* Footer */}
      {date && (
        <div className="px-5 py-3 border-t border-gray-50 flex items-center gap-1.5 text-xs text-gray-400">
          <Calendar className="size-3 shrink-0" />
          {date}
        </div>
      )}
    </div>
  );
}
