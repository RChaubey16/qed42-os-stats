import { unstable_cache } from "next/cache";
import type { NextRequest } from "next/server";
import { fetchProjectInfo, computeImpactScore, computeProjectWeight } from "@/lib/project-usage";

// ─── Constants ────────────────────────────────────────────────────────────────

const ORG_NODE_ID = "2149203";
const BASE_JSONAPI =
  "https://new.drupal.org/jsonapi/views/contribution_records/by_organization";
const PAGE_SIZE = 50;
const UA = "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)";

// Concurrent requests when fetching per-project usage data
const INSTALL_CONCURRENCY = 5;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ProjectStat {
  name: string;
  credits: number;
  weightageCredits: number;
  creditWeight: number;
  installs: number;
  impactScore: number;
  drupalUrl: string;
}

export interface OrgStatsResult {
  months: number;
  periodLabel: string;
  totalCredits: number;
  totalWeightageCredits: number;
  projects: ProjectStat[];
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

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

// ─── Fetchers ─────────────────────────────────────────────────────────────────

function buildPageUrl(page: number, months: number): string {
  const p = new URLSearchParams({
    page: String(page),
    "views-argument[0]": ORG_NODE_ID,
    "views-argument[1]": ORG_NODE_ID,
    "views-filter[last_status_change]": `${months} months ago`,
  });
  return `${BASE_JSONAPI}?${p.toString()}`;
}

interface RawPage {
  meta: { count: number };
  data: Array<{ attributes: { field_project_name: string } }>;
}

async function fetchRawPage(url: string): Promise<RawPage> {
  const res = await fetch(url, {
    headers: { Accept: "application/vnd.api+json", "User-Agent": UA },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Drupal API error: ${res.status}`);
  return res.json();
}

/** Process an array with at most `concurrency` items in flight at once */
async function withConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = await Promise.all(items.slice(i, i + concurrency).map(fn));
    results.push(...batch);
  }
  return results;
}

async function _fetchOrgStats(months: number): Promise<OrgStatsResult> {
  // 1. Fetch page 0 to learn total count
  const first = await fetchRawPage(buildPageUrl(0, months));
  const totalCredits = parseInt(String(first.meta.count), 10);
  const totalPages = Math.ceil(totalCredits / PAGE_SIZE);

  // 2. Fetch remaining pages in parallel
  const rest =
    totalPages > 1
      ? await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            fetchRawPage(buildPageUrl(i + 1, months))
          )
        )
      : [];

  // 3. Aggregate credits by project
  const allItems = [first, ...rest].flatMap((p) => p.data);
  const creditMap = new Map<string, number>();
  for (const item of allItems) {
    const proj = item.attributes.field_project_name ?? "unknown";
    creditMap.set(proj, (creditMap.get(proj) ?? 0) + 1);
  }

  // 4. Fetch project info (installs + ai ecosystem membership) in batches (cached 24h)
  const projectNames = Array.from(creditMap.keys());
  const projectInfoList = await withConcurrency(
    projectNames,
    INSTALL_CONCURRENCY,
    async (name) => {
      try {
        return await fetchProjectInfo(name);
      } catch {
        // API failure — return a zero-install fallback without caching the error
        return { installs: 0, isStrategic: false };
      }
    }
  );
  const projectInfoMap = new Map(
    projectNames.map((name, i) => [name, projectInfoList[i]])
  );

  // 5. Build final project stats with impact scores and Drupal.org weighted credits
  const projects: ProjectStat[] = Array.from(creditMap.entries())
    .map(([name, credits]) => {
      const { installs, isStrategic } = projectInfoMap.get(name) ?? { installs: 0, isStrategic: false };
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
    // Default sort: by credits DESC (UI can re-sort client-side)
    .sort((a, b) => b.credits - a.credits);

  const totalWeightageCredits = Math.round(
    projects.reduce((sum, p) => sum + p.weightageCredits, 0)
  );

  return {
    months,
    periodLabel: buildPeriodLabel(months),
    totalCredits,
    totalWeightageCredits,
    projects,
  };
}

// Cache per `months` value — revalidate every hour
const fetchOrgStats = unstable_cache(
  _fetchOrgStats,
  ["org-stats-qed42"],
  { revalidate: 3600, tags: ["org-stats"] }
);

// ─── Route handler ────────────────────────────────────────────────────────────

const ALLOWED_MONTHS = new Set([1, 2, 3, 6, 12]);

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("months");
  const months = raw ? parseInt(raw, 10) : 12;

  if (!ALLOWED_MONTHS.has(months)) {
    return Response.json({ error: "Invalid months value." }, { status: 400 });
  }

  try {
    const result = await fetchOrgStats(months);
    return Response.json(result);
  } catch {
    return Response.json(
      { error: "Failed to fetch organisation stats from Drupal.org." },
      { status: 502 }
    );
  }
}
