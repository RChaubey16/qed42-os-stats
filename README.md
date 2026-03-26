# DrupalOS Stats

A dashboard for tracking [QED42](https://www.drupal.org/qed42)'s contribution activity on Drupal.org — org-level credits, project breakdowns, individual contribution lookups, and team member profiles.

## Features

- **Org Stats** — total credits earned over configurable periods (1, 2, 3, 6, or 12 months) with year-over-year comparison
- **Project Breakdown** — all contributed projects, sortable by raw credits or impact score (`credits x log10(installs + 1)`)
- **Credit Weightage** — weighted credit scores using Drupal.org's formula, with strategic/core projects receiving maximum weight
- **Contributions Lookup** — search any Drupal.org user's contribution history
- **Team Members** — QED42 member directory with profiles, job titles, avatars, and tenure

## Tech Stack

- [Next.js 16](https://nextjs.org) — App Router, Server Components, Server Actions
- [React 19](https://react.dev)
- [TypeScript 5](https://www.typescriptlang.org)
- [Tailwind CSS v4](https://tailwindcss.com)
- [shadcn/ui](https://ui.shadcn.com) — Radix UI + CVA components
- [lucide-react](https://lucide.dev) — icons
- Data sourced from [Drupal.org](https://www.drupal.org) public APIs (no database, no API keys)

## Project Structure

```
app/
  layout.tsx                    # Root layout with Navbar
  page.tsx                      # / — Org stats dashboard
  actions.ts                    # Server actions (cache invalidation)
  contributions/page.tsx        # /contributions — User contribution lookup
  members/page.tsx              # /members — Team member directory
  api/
    org-stats/route.ts          # Org credits + project breakdown
    org-stats/count/route.ts    # Total credit count (for YoY comparison)
    contributions/route.ts      # Per-user contribution proxy
    org-members/route.ts        # Team member scraper
components/
  org-stats-viewer.tsx          # Main dashboard UI (client)
  contribution-viewer.tsx       # User contribution search (client)
  contribution-card.tsx         # Single contribution display
  navbar.tsx                    # Top navigation
  footer.tsx                    # Footer
  ui/                           # shadcn components
lib/
  org-members.ts                # HTML scraping for team members
  project-usage.ts              # Install counts, credit weight calculations
  utils.ts                      # Utility functions
```

## Routes

| Path | Description |
|------|-------------|
| `/` | QED42 org stats with period filters and project breakdown |
| `/contributions` | Per-user contribution record lookup |
| `/members` | QED42 team member directory |

## API Endpoints

| Route | Description |
|-------|-------------|
| `GET /api/org-stats?months=N` | Org credits + project breakdown for last N months |
| `GET /api/org-stats/count?months=N` | Total credit count only (used for YoY comparison) |
| `GET /api/contributions?username=X&months=N` | Contribution records for a Drupal.org user |
| `GET /api/org-members` | All QED42 Drupal.org members |

## Credit Weight Calculation

Projects are assigned a credit weight based on their install count and strategic importance:

- **Strategic/Core projects** (Drupal Core, Drupal AI, Experience Builder, Drupal CMS, Project Browser, Canvas, and 50+ Drupal CMS recipe modules) always receive the maximum weight of **10**
- **Other projects**: `ceil(installs / 10,000) / 10` (minimum weight: 1) — follows Drupal.org's official formula

**Impact score** balances raw contribution count with project popularity:
```
impact = credits x log10(installs + 1)
```

## Caching

All Drupal.org data is cached server-side via `unstable_cache`:

| Data | TTL | Cache Tag |
|------|-----|-----------|
| Org stats (credits, projects) | 1 hour | `org-stats` |
| Project install counts | 24 hours | `project-usage` |
| Org members | 1 hour | `org-members` |

The Refresh button on the org stats page invalidates `org-stats` and `project-usage` caches on demand.

## Getting Started

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3002](http://localhost:3002).

No environment variables or API keys required — all data comes from public Drupal.org APIs.

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start dev server (port 3002) |
| `pnpm build` | Production build |
| `pnpm start` | Start production server |
| `pnpm lint` | Run ESLint |
