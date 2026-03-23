# DrupalOS Stats

A dashboard for tracking QED42's contribution activity on Drupal.org — org-level credits, project breakdowns, and team member profiles.

## Features

- **Org Stats** — total credits by period (last month, 2, 3, 6, 12 months) with year-over-year comparison
- **Project Breakdown** — sortable by credits or impact score (credits × log₁₀(installs + 1))
- **Contributions** — lookup contribution records for any Drupal.org user
- **Team Members** — all QED42 members on Drupal.org with profile links

## Stack

- [Next.js 16](https://nextjs.org) — App Router, server components, server actions
- [Tailwind CSS v4](https://tailwindcss.com)
- [lucide-react](https://lucide.dev) icons
- Data from [Drupal.org](https://www.drupal.org) public APIs

## Routes

| Path | Description |
|------|-------------|
| `/` | QED42 org stats with period filters |
| `/contributions` | Per-user contribution record lookup |
| `/members` | QED42 team member directory |

## API Endpoints

| Route | Description |
|-------|-------------|
| `GET /api/org-stats?months=N` | Org credits + project breakdown for last N months |
| `GET /api/org-stats/count?months=N` | Total credit count only (used for YoY comparison) |
| `GET /api/contributions?username=X&months=N` | Contribution records for a user |
| `GET /api/org-members` | All QED42 Drupal.org members |

## Caching

All Drupal.org data is cached server-side via `unstable_cache`:

- Org stats — 1 hour (`org-stats` tag)
- Project install counts — 24 hours (`project-usage` tag)
- Org members — 1 hour (`org-members` tag)

The Refresh button on the org stats page invalidates `org-stats` and `project-usage` caches on demand.

## Getting Started

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).
