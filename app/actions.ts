"use server";

import { revalidateTag } from "next/cache";

export async function invalidateOrgStatsCache() {
  revalidateTag("org-stats", "seconds");
  revalidateTag("project-usage", "seconds");
}
