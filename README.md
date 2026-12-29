# Statusloop

**Weekly project updates and stakeholder feedback, in one place.**

Feedback on projects usually ends up spread across email, Slack threads and meetings, so it's hard to track and act on. In Statusloop, project leads post a short weekly update and stakeholders respond in the app with a quick rating and optional comments. Each update and its feedback stay together, and you can see how a project is trending week by week.

> **Status:** in planning. The v1 scope, data model and backlog are written; no application code yet.

## How it works

1. **A lead posts an update** using a fixed template:
   - Done this week
   - Next week
   - Risks / blockers
2. **Stakeholders respond** with a rating (**On track**, **At risk** or **Off track**) and, if they like, a comment.
3. **Everyone gets notified** in the app when there's a new update or response.
4. **The history builds up.** Past updates and feedback stay available, and a chart shows how ratings change week by week.

## v1 features

- Multi-tenant SaaS: each company gets its own organization
- Sign-up and login with three roles: **Org Admin**, **Lead** and **Stakeholder**
- Projects with invited stakeholders
- Weekly updates using the fixed three-section template, posted whenever the lead likes
- Structured ratings plus optional comments
- In-app notifications (bell and unread badge)
- Update history and a rating trend chart
- Responsive web app for desktop and mobile browsers

Not in v1: email, Slack or Teams integrations, email notifications, AI features, billing, custom templates, reminders and native mobile apps. See the [plan](_docs/plan.md) for the reasons.

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript |
| Database | PostgreSQL on Neon |
| ORM | Drizzle |
| Auth | Better Auth (organization plugin) |
| UI | Tailwind CSS, shadcn/ui, Recharts |
| Transactional email | Resend or Postmark (invites and account emails only) |
| Hosting | Vercel |

## Documentation

- [Plan](_docs/plan.md): product definition, v1 scope, decision log and tech stack
- [Data model](_docs/data-model.md): entities, relationships, permissions and rules
- [Backlog](_docs/tasks.md): the v1 build broken into small tasks

## Getting started

Setup instructions will be added once the project scaffold is in place (backlog task 1).
