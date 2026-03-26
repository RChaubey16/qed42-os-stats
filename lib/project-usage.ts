import { unstable_cache } from "next/cache";

const UA = "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)";

/**
 * Drupal.org node IDs of all known strategic initiative hub projects.
 * Any project whose field_project_ecosystem references one of these NIDs is
 * treated as part of that strategic initiative and receives the maximum credit weight.
 *
 * How these were found: each strategic project's node was fetched via
 * api-d7/node.json?field_project_machine_name=<name> and its nid recorded.
 *
 * | Machine name      | NID     | Notes                              |
 * |-------------------|---------|------------------------------------|
 * | drupal            | 3060    | Drupal Core (hub for core modules) |
 * | ai                | 3346420 | Drupal AI initiative (~349 modules)|
 * | experience_builder| 3437806 | Starshot / Experience Builder      |
 * | drupal_cms        | 3466967 | Drupal CMS                         |
 * | project_browser   | 1143512 | Project Browser initiative         |
 * | canvas            | 2431121 | Drupal Canvas initiative           |
 */
const STRATEGIC_ECOSYSTEM_NIDS = new Set([
  "3060",    // drupal (core)
  "3346420", // ai
  "3437806", // experience_builder
  "3466967", // drupal_cms
  "1143512", // project_browser
  "2431121", // canvas
]);

export interface ProjectInfo {
  installs: number;
  /** True when the project is itself strategic or belongs to a strategic initiative ecosystem. */
  isStrategic: boolean;
}

async function _fetchProjectInfo(name: string): Promise<ProjectInfo> {
  const url = `https://www.drupal.org/api-d7/node.json?field_project_machine_name=${encodeURIComponent(name)}&limit=1`;
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    cache: "no-store",
  });
  // Throw on HTTP errors so unstable_cache does not store the failure.
  // The caller catches this and falls back to { installs: 0, isStrategic: false }.
  if (!res.ok) throw new Error(`Project API ${res.status} for ${name}`);
  const data = await res.json();
  const item = (data.list ?? [])[0];
  // A missing project is a real "no data" result — cache it as-is.
  if (!item) return { installs: 0, isStrategic: false };

  const usage: Record<string, unknown> = item.project_usage ?? {};
  const installs = Object.values(usage).reduce((sum: number, v) => {
    const n = parseInt(String(v), 10);
    return sum + (isNaN(n) ? 0 : n);
  }, 0);

  const ecosystems: Array<{ id?: string }> = item.field_project_ecosystem ?? [];
  const isStrategic = ecosystems.some((e) => e.id && STRATEGIC_ECOSYSTEM_NIDS.has(e.id));

  return { installs, isStrategic };
}

// Cache each project's info for 24 hours — install counts and ecosystem membership change slowly
export const fetchProjectInfo = unstable_cache(
  _fetchProjectInfo,
  ["project-info"],
  { revalidate: 86400, tags: ["project-usage"] }
);

/** Impact score: credits × log₁₀(installs + 1) — balances raw count with project reach */
export function computeImpactScore(credits: number, installs: number): number {
  return credits * Math.log10(installs + 1);
}

/**
 * Projects officially designated as Strategic Initiatives or Drupal Core by the
 * Drupal Association. These always receive the maximum weight of 10, regardless
 * of their active install count.
 *
 * Also includes all contributed modules and themes that ship as part of Drupal CMS
 * recipes (fetched from git.drupalcode.org/project/drupal_cms, recipes/ directory).
 * These are considered part of the Drupal CMS strategic initiative.
 *
 * Source: https://www.drupal.org/community-initiatives
 * Recipe components: https://git.drupalcode.org/project/drupal_cms/-/tree/HEAD/recipes
 */
const STRATEGIC_PROJECTS = new Set([
  // ── Core strategic initiatives ──────────────────────────────────────────────
  "drupal",             // Drupal Core
  "ai",                 // Drupal AI (strategic initiative)
  "experience_builder", // Starshot / Experience Builder initiative
  "drupal_cms",         // Drupal CMS
  "project_browser",    // Project Browser (strategic initiative)
  "canvas",             // Drupal Canvas (strategic initiative)

  // ── Drupal CMS recipe components (contrib modules & themes) ─────────────────
  // Source: drupal_cms recipes/*/recipe.yml install: lists
  "announcements_feed",
  "automatic_updates",
  "autosave_form",
  "bpmn_io",
  "captcha",
  "coffee",
  "cva",
  "drupical",
  "easy_breadcrumb",
  "easy_encryption_admin",
  "eca",
  "editoria11y",
  "field_group",
  "focal_point",
  "friendlycaptcha",
  "gin",
  "gin_login",
  "gin_toolbar",
  "google_tag",
  "honeypot",
  "key",
  "klaro",
  "linkit",
  "login_emailusername",
  "media_file_delete",
  "media_library_bulk_upload",
  "menu_link_attributes",
  "mercury",
  "metatag",
  "modeler_api",
  "navigation",
  "navigation_extra_tools",
  "pathauto",
  "redirect",
  "sam",
  "scheduler",
  "search_api",
  "seo_checklist",
  "simple_sitemap",
  "svg_image",
  "tagify",
  "token",
  "trash",
  "view_password",
  "webform",
  "yoast_seo",
]);

/**
 * Drupal.org credit weight per fixed issue, based on project type and active installs.
 *
 * Uses Drupal.org's actual formula from the drupalorg module:
 *   weight = ceil(installs / 10_000) / 10
 *
 * This produces decimal weights in 0.1 increments (1.0, 1.1 … 10.0), matching
 * the "round up to the next tenth" behaviour documented in the Credit Tune-up.
 * A floor of 1 is applied so every project contributes at least 1 credit.
 *
 * Confirmed anchor points:
 *   Strategic/Core projects   → 10 (always, regardless of installs)
 *   ≥ 1,000,000 installs      → 10
 *   ≥ 300,000 installs        →  3  (confirmed)
 *   ≥ 200,000 installs        →  2  (confirmed)
 *   < 200,000 installs        →  1  (floor)
 *
 * The 400k–900k band is not publicly disclosed by Drupal.org; the formula
 * interpolates it linearly (+0.1 per 10k installs), which matches the pattern.
 *
 * Source: drupalorg/drupalorg.drush.inc · drush_drupalorg_org_credit()
 * Docs:   https://www.drupal.org/drupalorg/docs/marketplace/contribution-credit-weight-and-impact-on-ranking
 */
export function computeProjectWeight(
  installs: number,
  projectName?: string,
  isStrategic = false,
): number {
  if (isStrategic || (projectName && STRATEGIC_PROJECTS.has(projectName))) return 10;
  if (installs <= 0) return 1;
  return Math.max(1, Math.ceil(installs / 10_000) / 10);
}
