import { fetchOrgMembers } from "@/lib/org-members";

export async function GET() {
  try {
    const members = await fetchOrgMembers();
    return Response.json(members);
  } catch {
    return Response.json(
      { error: "Failed to fetch QED42 members from Drupal.org." },
      { status: 502 }
    );
  }
}
