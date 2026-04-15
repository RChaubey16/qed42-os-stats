import { unstable_cache } from "next/cache";
import type { NextRequest } from "next/server";

const ORG_NODE_ID = "2149203";
const BASE_JSONAPI =
  "https://new.drupal.org/jsonapi/views/contribution_records/by_organization";
const UA = "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function buildPeriodLabel(months: number): string {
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

export interface CreditCount {
  months: number | null;
  totalCredits: number;
  periodLabel: string;
  startDate?: string;
  endDate?: string;
}

async function _fetchCreditCount(months: number): Promise<CreditCount> {
  // Only page 0 — we only need meta.count, not the full dataset
  const p = new URLSearchParams({
    page: "0",
    "views-argument[0]": ORG_NODE_ID,
    "views-argument[1]": ORG_NODE_ID,
    "views-filter[last_status_change]": `${months} months ago`,
  });
  const res = await fetch(`${BASE_JSONAPI}?${p.toString()}`, {
    headers: { Accept: "application/vnd.api+json", "User-Agent": UA },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Drupal API error: ${res.status}`);
  const data = await res.json();
  return {
    months,
    totalCredits: parseInt(String(data.meta?.count ?? 0), 10),
    periodLabel: buildPeriodLabel(months),
  };
}

const fetchCreditCount = unstable_cache(
  _fetchCreditCount,
  ["org-credit-count"],
  { revalidate: 3600, tags: ["org-stats"] }
);

function buildDateRangeLabel(startDate: string, endDate: string): string {
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return `${MONTH_NAMES[m - 1]} ${d}, ${y}`;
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
