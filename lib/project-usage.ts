import { unstable_cache } from "next/cache";

const UA = "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)";

async function _fetchProjectInstalls(name: string): Promise<number> {
  // No type filter — works for project_module, project_core, project_theme, etc.
  const url = `https://www.drupal.org/api-d7/node.json?field_project_machine_name=${encodeURIComponent(name)}&limit=1`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return 0;
    const data = await res.json();
    const item = (data.list ?? [])[0];
    if (!item) return 0;
    const usage: Record<string, unknown> = item.project_usage ?? {};
    return Object.values(usage).reduce((sum: number, v) => {
      const n = parseInt(String(v), 10);
      return sum + (isNaN(n) ? 0 : n);
    }, 0);
  } catch {
    return 0;
  }
}

// Cache each project's install count for 24 hours — usage data changes slowly
export const fetchProjectInstalls = unstable_cache(
  _fetchProjectInstalls,
  ["project-installs"],
  { revalidate: 86400, tags: ["project-usage"] }
);

/** Impact score: credits × log₁₀(installs + 1) — balances raw count with project reach */
export function computeImpactScore(credits: number, installs: number): number {
  return credits * Math.log10(installs + 1);
}
