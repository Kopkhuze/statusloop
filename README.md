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

Not in v1: any email from the app (including notifications, verification and password reset), Slack or Teams integrations, AI features, billing, custom templates, reminders and native mobile apps. See the [plan](_docs/outdated/plan.md) for the reasons.

## Tech stack

| Area      | Choice                            |
| --------- | --------------------------------- |
| Framework | Next.js (App Router), TypeScript  |
| Database  | PostgreSQL on Neon                |
| ORM       | Drizzle                           |
| Auth      | Better Auth (organization plugin) |
| UI        | Tailwind CSS, shadcn/ui, Recharts |
| Hosting   | Vercel                            |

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

### Start the local database

You need [Docker](https://www.docker.com/) for the local PostgreSQL database.

```bash
cp .env.example .env
docker compose up -d
npm run db:migrate
```

`.env` holds `DATABASE_URL`, which points at the database from `docker-compose.yml`, and the Better Auth settings: set `BETTER_AUTH_SECRET` to a random value (for example from `openssl rand -base64 32`) and keep `BETTER_AUTH_URL` as the address you open the app at. `.env` is gitignored; keep real connection strings and secrets out of the code. The database tests need the database running, so start the database before `npm test`.

### Load sample data

```bash
npm run db:seed
```

This fills the local database with two organizations (Acme Corp and Globex), people in every role, projects with a few weeks of updates, responses and notifications, an archived project and a removed member. Running it again replaces the sample data with a fresh copy; it refuses to run when `NODE_ENV` is `production`. The tests also leave a fresh copy behind.

Every sample login uses the password `statusloop-demo`:

| Email                       | Who                                               |
| --------------------------- | ------------------------------------------------- |
| `ada@seed.statusloop.test`  | Acme admin                                        |
| `leo@seed.statusloop.test`  | Acme lead, leads Website relaunch and Mobile app  |
| `lia@seed.statusloop.test`  | Acme lead, leads Website relaunch and Office move |
| `sam@seed.statusloop.test`  | Acme stakeholder                                  |
| `sky@seed.statusloop.test`  | Acme stakeholder                                  |
| `remy@seed.statusloop.test` | Acme stakeholder, removed from Website relaunch   |
| `max@seed.statusloop.test`  | In both: Acme stakeholder and Globex lead         |
| `gina@seed.statusloop.test` | Globex admin                                      |
| `gus@seed.statusloop.test`  | Globex stakeholder                                |

### Change the database schema

Tables are defined with Drizzle in `db/schema.ts`, and the app gets its database client from `db/index.ts`. After changing the schema:

```bash
npm run db:generate   # writes a new migration to drizzle/
npm run db:migrate    # applies pending migrations to the database
```

Commit the generated files in `drizzle/` with the schema change.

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
| `npm run db:generate`  | Creates a migration from changes to `db/schema.ts`         |
| `npm run db:migrate`   | Applies pending migrations to the database                 |

Tests live next to the code they cover, or in `tests/`, and are named `*.test.ts`.

### Continuous integration

Every push and pull request runs `lint`, `typecheck`, `format:check` and `test` on Node 24 with GitHub Actions (`.github/workflows/ci.yml`). A PostgreSQL service is started for the run, and migrations are applied before the tests. The run fails if any of them fails, and the failed step shows which check it was.

## Company data

All companies share one database. Every company-owned table has an `org_id` column (the `orgId` property in `db/schema.ts`), and **all company data is read and written through the tenant-scoping helper in `lib/tenant-db.ts`**, never with queries that skip the `org_id` filter.

In request code, `tenantDb()` uses the signed-in user's active organization:

```ts
import { eq } from "drizzle-orm";

import { project } from "@/db/schema";
import { tenantDb } from "@/lib/tenant-db";

const scoped = await tenantDb();
const projects = await scoped.select(project); // this organization's only
await scoped.insert(project, { name: "Website", createdBy: userId }); // org_id is set for you
await scoped.update(project, { name: "Site" }, eq(project.id, projectId));
await scoped.delete(project, eq(project.id, projectId));
```

- Every select, update and delete gets `org_id = <active organization>` added; inserts get `org_id` filled in.
- Writing a row with another organization's `org_id` throws a `TenantScopeError`.
- With no session, no active organization, or when the user is no longer a member of it, `tenantDb()` throws a `TenantScopeError` rather than returning unscoped data.
- Outside a request (seed scripts, background code), use `forOrganization(orgId)` with an explicit organization ID.

Better Auth's own organization tables (`member`, `invitation`) are read and written through Better Auth's API, which scopes them itself. Any direct query on them goes through this helper too.
