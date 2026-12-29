# Statusloop — v1 Scope

_Last updated: 2026-12-29_

## Product definition

A SaaS web app where project leads post weekly updates and stakeholders respond in the app, so all project feedback lives in one place instead of being scattered across email, Slack, and meetings.

## Problem

Feedback on projects comes in scattered across different channels, making it hard to track and act on.

## v1 — In scope

### Accounts & organizations
- Multi-tenant SaaS: each company has its own organization
- Full accounts (sign up / log in)
- Three roles:
  - **Org Admin** — manages the organization account and users
  - **Lead** — creates projects, invites stakeholders, posts weekly updates
  - **Stakeholder** — reads updates and responds

### Projects
- Leads create projects and invite stakeholders to them

### Weekly updates
- Fixed template with three sections:
  - **Done this week**
  - **Next week**
  - **Risks / blockers**
- Leads post whenever they like (no enforced schedule)

### Stakeholder feedback
- Structured rating per update: **On track / At risk / Off track**
- Optional free-text comments

### Notifications
- In-app notifications (bell icon / badge) for new updates and responses

### History & trends
- History of past updates and their feedback
- Trend chart of stakeholder ratings week by week

### Platform
- Responsive web app (desktop and mobile browsers)

### Pricing
- Free during v1; no billing

## v1 — Out of scope (parked for later)

- Email, Slack, Teams, or other channel integrations
- Email notifications
- Any other email from the app: no email verification, password reset or invitation emails. Invitations use an invite link that the admin copies and shares
- AI features (feedback summaries, drafting updates)
- Payments and pricing plans
- Custom update templates
- Reminders and response deadlines
- Native mobile apps (iOS / Android)

## Key risk

v1 solves scattered feedback by giving people **one place to respond**, not by gathering feedback from existing channels. Success depends on stakeholders being willing to use another app, so the in-app notifications and a low-effort rating are critical.

## Decision log

| # | Question | Decision |
|---|----------|----------|
| 1 | Tool concept | Lead posts weekly updates, stakeholders respond |
| 2 | Problem | Feedback is scattered across channels |
| 3 | Scale | SaaS product for other companies |
| 4 | Centralizing feedback | Respond in-app only (changed from pulling from channels) |
| 5 | First channel | N/A — no external channels in v1 |
| 6 | Response format | Structured rating + optional comments |
| 7 | Stakeholder access | Full accounts |
| 8 | Notifications | In-app notifications |
| 9 | AI | No AI in v1 |
| 10 | Platform | Responsive web app |
| 11 | Payments | Free in v1 |
| 12 | Roles | Org Admin, Lead, Stakeholder |
| 13 | Update format | Fixed template (Done / Next / Risks) |
| 14 | History | History + rating trend chart |
| 15 | Weekly rhythm | Not enforced — post anytime |
| 16 | Tech stack | Next.js full-stack (TypeScript) |
| 17 | Auth | Better Auth (organization plugin for orgs, roles, invites) |
| 18 | ORM | Drizzle |
| 19 | Notification delivery | Polling (30–60s); upgrade to live push later if needed |
| 20 | Hosting | Vercel (app) + Neon (Postgres) |
| 21 | Email | None in v1, for simplicity: no verification or password reset, and invitations are shared as a copyable link |

## Tech stack

- **Framework:** Next.js (App Router), TypeScript
- **Database:** PostgreSQL on Neon — single shared database, `org_id` on every tenant-owned table, enforced via a shared query helper
- **ORM:** Drizzle
- **Auth:** Better Auth with the organization plugin (sign-up, login, orgs, roles, invites); users stored in our Postgres
- **UI:** Tailwind CSS + shadcn/ui, Recharts for the rating trend chart
- **Notifications:** stored in the database; the client polls for the unread count
- **Email:** none in v1. Invitations are shared as a copyable link
- **Hosting:** Vercel

## Next steps

- ~~Choose tech stack~~ — done (see Tech stack)
- ~~Define data model~~ — done, see [data-model.md](data-model.md)
- ~~Write v1 backlog~~ — done, see [tasks.md](tasks.md)
- Sketch main screens
