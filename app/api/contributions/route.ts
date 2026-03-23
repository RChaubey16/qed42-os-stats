import type { NextRequest } from "next/server";

/**
 * Proxy route — forwards contribution requests to Drupal's API server-side,
 * bypassing any browser CORS restrictions.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const username = searchParams.get("username");
  const months = searchParams.get("months") || "12";
  const machineName = searchParams.get("machine_name");

  if (!username || username.trim() === "") {
    return Response.json({ error: "Username is required" }, { status: 400 });
  }

  const params = new URLSearchParams({
    username: username.trim(),
    organization: "qed42",
    months,
  });
  if (machineName) params.set("machine_name", machineName);

  const apiUrl = `https://new.drupal.org/contribution-records-by-organization-by-user?${params.toString()}`;

  try {
    const res = await fetch(apiUrl, {
      headers: {
        Accept: "application/json, */*",
        "User-Agent":
          "Mozilla/5.0 (compatible; DrupalStats/1.0; +https://drupal.org)",
      },
      // No caching — results should always be fresh
      cache: "no-store",
    });

    if (!res.ok) {
      return Response.json(
        { error: `Upstream API responded with status ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    return Response.json(data);
  } catch {
    return Response.json(
      { error: "Failed to reach the Drupal.org API. Please try again." },
      { status: 502 }
    );
  }
}
