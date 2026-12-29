# Statusloop

**Weekly project updates and stakeholder feedback, in one place.**

Feedback on projects usually ends up spread across email, Slack threads and meetings, so it's hard to track and act on. In Statusloop, project leads post a short weekly update and stakeholders respond in the app with a quick rating and optional comments. Each update and its feedback stay together, and you can see how a project is trending week by week.

> **Status:** early development. The v1 scope, data model and backlog are written, and the app is being built from the [v1 issues](https://github.com/Kopkhuze/statusloop/issues).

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

Not in v1: email, Slack or Teams integrations, email notifications, AI features, billing, custom templates, reminders and native mobile apps. See the [plan](_docs/outdated/plan.md) for the reasons.

## Tech stack

| Area                | Choice                                               |
| ------------------- | ---------------------------------------------------- |
| Framework           | Next.js (App Router), TypeScript                     |
| Database            | PostgreSQL on Neon                                   |
| ORM                 | Drizzle                                              |
| Auth                | Better Auth (organization plugin)                    |
| UI                  | Tailwind CSS, shadcn/ui, Recharts                    |
| Transactional email | Resend or Postmark (invites and account emails only) |
| Hosting             | Vercel                                               |

## Documentation

- [Plan](_docs/outdated/plan.md): product definition, v1 scope, decision log and tech stack
- [Data model](_docs/outdated/data-model.md): entities, relationships, permissions and rules
- [Backlog](_docs/outdated/tasks.md): the v1 build broken into small tasks

## Getting started

You need [Node.js](https://nodejs.org/) 24 or later, which includes npm.

```bash
git clone https://github.com/Kopkhuze/statusloop.git
cd statusloop
npm install
```

### Run the dev server

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). The page reloads as you edit files.

### Run the tests and checks

| Command                | What it does                                               |
| ---------------------- | ---------------------------------------------------------- |
| `npm test`             | Runs the tests once with Vitest                            |
| `npm run test:watch`   | Re-runs the tests as files change                          |
| `npm run lint`         | Checks the code with ESLint                                |
| `npm run typecheck`    | Generates Next.js route types and checks TypeScript        |
| `npm run format`       | Formats every file with Prettier                           |
| `npm run format:check` | Reports files that aren't formatted, without changing them |

Tests live next to the code they cover, or in `tests/`, and are named `*.test.ts`.
