## Commands

- `npm install` - install dependencies
- `npm test` - the whole suite
- `npx vitest run tests/smoke.test.ts` - one test file
- `npm run lint`, `npm run typecheck`, `npm run format:check` - run
  these and `npm test` before finishing; CI runs the same checks

## Context

- `_docs/outdated/plan.md` - v1 scope and tech stack
- `_docs/outdated/data-model.md` - tables, permissions and rules
- `_docs/outdated/tasks.md` - the backlog; each task is a GitHub issue with the
  same number

## Rules

- Dependencies are added in `package.json`. Packages named in the
  issue you are working on are approved; do not add any other without
  asking
- All company data is read and written through the tenant-scoping
  helper (issue #8), never with raw queries that skip the `org_id`
  filter
- Permission checks go through the authorization module (issue #14),
  not ad-hoc role checks in pages or routes
- Stay inside v1 scope: no email of any kind (notifications,
  verification, password reset or invitations), integrations, AI
  features or billing
- Tests are named `*.test.ts`, next to the code they cover or in
  `tests/`
- One branch per issue; the PR description includes `Closes #N`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
