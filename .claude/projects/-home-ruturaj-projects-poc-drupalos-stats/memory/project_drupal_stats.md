---
name: drupalos-stats project context
description: Key facts about the Drupal contribution stats Next.js app built in this repo
type: project
---

Drupal.org contribution viewer built with Next.js 16.2.1 (App Router, RSC), React 19, Tailwind v4, shadcn/ui (nova preset, radix base), pnpm.

Key facts:
- API: `https://new.drupal.org/contribution-records-by-user?username={USERNAME}&months={MONTHS}` — returns 302 redirect to a JSON:API endpoint; proxied server-side at `/api/contributions` to avoid CORS, and requires a `User-Agent` header or Drupal returns 403
- JSON:API response: `{ data: [{ type, id, links, attributes: { title, created, field_project_name, path.alias, field_source_link.uri, ... }, relationships }] }` — must be normalised before display
- Normalisation happens in `components/contribution-viewer.tsx` → `normalizeJsonApiRecord()` which flattens attributes to top-level fields
- Dark-only theme forced via `class="dark"` on `<html>` element, custom oklch palette in `.dark {}` in globals.css
- Fonts: Syne (headings, --font-syne), Outfit (body, --font-outfit), JetBrains Mono (code/metadata, --font-mono)
- File structure: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `app/api/contributions/route.ts`, `components/contribution-viewer.tsx` (client), `components/contribution-card.tsx`, `components/ui/` (shadcn), `lib/utils.ts`

**Why:** Contribution history period is 12 or 24 months, driven by `?months=` param.
**How to apply:** When modifying the contribution display, remember the JSON:API normalizer in contribution-viewer.tsx is the single source of truth for field mapping.
