import { unstable_cache } from "next/cache";

export interface OrgMember {
  username: string;
  displayName: string;
  uid: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  tenure: string | null;
  profileUrl: string;
}

const ORG_NODE_ID = "2149203";
const BASE_URL = `https://www.drupal.org/node/${ORG_NODE_ID}/users`;
const TOTAL_PAGES = 3; // pages 0, 1, 2

const USER_AGENT =
  "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)";

function parsePageHtml(html: string): OrgMember[] {
  const members: OrgMember[] = [];

  // Match each <li class="views-row ...">…</li>
  const rowPattern = /<li class="views-row[^"]*">([\s\S]*?)<\/li>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowPattern.exec(html)) !== null) {
    const row = rowMatch[1];

    // <a href="/u/SLUG" … class="username">DISPLAY NAME</a>
    const anchorMatch = row.match(
      /href="\/u\/([^"]+)"[^>]*data-uid="([^"]+)"[^>]*class="username">([^<]+)<\/a>/
    );
    if (!anchorMatch) continue;

    const [, slug, uid, rawName] = anchorMatch;

    // First <img src="…"> inside the row (the avatar)
    const imgMatch = row.match(/<img src="([^"]+)"/);

    // Job title between <h3>…</h3> inside views-field-field-job-title
    const jobMatch = row.match(
      /views-field-field-job-title[\s\S]*?<h3>([\s\S]*?)<\/h3>/
    );

    // Tenure: "On Drupal.org for X years Y months"
    const tenureMatch = row.match(/On Drupal\.org for ([^<\n]+)/);

    const avatarSrc = imgMatch ? imgMatch[1] : null;
    const isDefaultAvatar =
      avatarSrc?.includes("default-avatar") ?? false;

    members.push({
      username: slug,
      displayName: rawName.trim(),
      uid,
      avatarUrl: isDefaultAvatar ? null : avatarSrc,
      jobTitle: jobMatch ? jobMatch[1].trim() : null,
      tenure: tenureMatch ? tenureMatch[1].trim() : null,
      profileUrl: `https://www.drupal.org/u/${slug}`,
    });
  }

  return members;
}

async function fetchPage(page: number): Promise<OrgMember[]> {
  const url = page === 0 ? BASE_URL : `${BASE_URL}?page=${page}`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    cache: "no-store",
  });
  if (!res.ok) return [];
  const html = await res.text();
  return parsePageHtml(html);
}

async function _fetchAllMembers(): Promise<OrgMember[]> {
  const pages = await Promise.all(
    Array.from({ length: TOTAL_PAGES }, (_, i) => fetchPage(i))
  );
  return pages.flat();
}

// Cache for 1 hour — org member lists change infrequently
export const fetchOrgMembers = unstable_cache(_fetchAllMembers, ["org-members-qed42"], {
  revalidate: 3600,
  tags: ["org-members"],
});
