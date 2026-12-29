# Statusloop — v1 Backlog

_Last updated: 2026-12-29_

Every task can be done in one session. Each one says what it assumes already exists, so you can pick it up without reading the others. The GitHub issues are the current version of each task; this file may lag behind them. Background: [plan.md](plan.md) (scope and stack) and [data-model.md](data-model.md) (tables, permissions, rules).

**Stack:** Next.js (App Router, TypeScript), PostgreSQL on Neon, Drizzle ORM, Better Auth with the organization plugin, Tailwind CSS + shadcn/ui, Recharts, hosted on Vercel. No email in v1.

---

## 1. Set up an empty project with a passing test
Goal: Create an empty Next.js project with one test that passes.
Description: Create a Next.js app (App Router, TypeScript, strict mode) in the repository root, with ESLint and Prettier set up. Add Vitest with one trivial passing test, plus `test`, `lint` and `typecheck` scripts in `package.json`. Add setup instructions to the existing README: how to install, run the dev server and run the tests.

## 2. Add continuous integration
Goal: Every push and pull request runs lint, typecheck and tests automatically.
Description: Add a GitHub Actions workflow that installs dependencies and runs the project's `lint`, `typecheck` and `test` scripts on Node LTS. It assumes those three scripts exist in `package.json`. The workflow should fail if any of them fails.

## 3. Connect to the database with Drizzle
Goal: The app can connect to PostgreSQL and run migrations.
Description: Add Drizzle ORM and drizzle-kit, configured with a `DATABASE_URL` environment variable (Neon in production; a local Postgres via Docker Compose for development). Add scripts to generate and apply migrations, a shared database client module, and an `.env.example`. Add one test that connects to the database and runs `select 1`.

## 4. Build the app shell and base UI
Goal: A responsive page layout that every screen can use.
Description: Set up Tailwind CSS and shadcn/ui in the Next.js app. Build a layout with a top bar (app name, a placeholder bell icon, a placeholder user menu) and a main content area that works from phone width up to desktop. Add a simple home page that uses the layout.

## 5. Add email and password sign-up and login
Goal: People can create an account, log in and log out.
Description: Set up Better Auth with its Drizzle adapter and email/password sign-in, and generate its tables (`user`, `session`, `account`, `verification`) as a migration. Build sign-up, login and logout pages. Redirect logged-out visitors from app pages to the login page. Add a test showing that a protected page redirects when there's no session.

## 6. ~~Send transactional email~~ (dropped: no email in v1)
Goal: The app can send verification and password-reset emails.
Description: Add an email-sending module using Resend (with an `EMAIL_API_KEY` environment variable). In development it prints messages to the console instead of sending them. Connect it to Better Auth's email-verification and password-reset hooks, and build the "forgot password" and "reset password" pages. This email is only for account actions; the product has no email notifications in v1.

## 7. Set up organizations with custom roles
Goal: A new user creates an organization and becomes its Admin.
Description: Turn on Better Auth's organization plugin and configure three custom roles, `admin`, `lead` and `stakeholder`, replacing the default owner/admin/member. After signing up, a user without an organization is asked to create one (name and URL slug) and becomes its `admin`. Store the active organization on the session.

## 8. Add a tenant-scoping helper
Goal: Every database query on company data is automatically limited to the active organization.
Description: Every company-owned table in this app has an `org_id` column, and all companies share one Postgres database. Build a helper that reads the active organization from the session and adds the `org_id` filter to reads and writes. Add tests proving that a user in org A can't read or change org B's rows. Document in the README that all company data must be accessed through this helper.

## 9. Add an organization switcher
Goal: Someone who belongs to several organizations can move between them.
Description: A user can be a member of several organizations (Better Auth's `member` table) and has a different role in each. Add a switcher to the top bar that lists the user's organizations and changes the session's active organization. Hide the switcher when the user belongs to only one.

## 10. Let the Org Admin manage members
Goal: An Org Admin can see, re-role and remove members of their organization.
Description: Build an organization settings page, visible only to users with the `admin` role, that lists members with their role (`admin`, `lead`, `stakeholder`). Admins can change a member's role and remove members. An organization must always keep at least one admin.

## 11. Add organization invitations
Goal: An Org Admin can invite someone by email to join the organization with a chosen role.
Description: Use Better Auth's invitation flow: an Admin enters an email and a role, and the app shows a link for the Admin to copy and send (no email in v1). The link works whether the invitee is new (they sign up, then join) or already has an account in another organization. Show pending invitations on the members page so they can be canceled, and handle expired invitations.

## 12. Create projects
Goal: Admins and Leads can create a project.
Description: Add a `project` table (`id`, `org_id`, `name`, `description`, `created_by`, `archived_at`, `created_at`) and a `project_member` table (`project_id`, `user_id`, `org_id`, `project_role` = `lead`/`stakeholder`, `added_at`, `removed_at`, unique on project and user). Build a "New project" form for users whose org role is `admin` or `lead`. The creator is added automatically as a project `lead`.

## 13. Build the project list and project page
Goal: Users see the projects they belong to and can open each one.
Description: Build a projects list showing the active organization's projects the user is a member of (Org Admins see all of them, labeled with the user's role on each). Build a project page with the name, description and member list, and a placeholder area for updates. Users who aren't members of a project get a not-found page instead of its contents.

## 14. Add project permission checks
Goal: One place in the code decides what a user may do on a project.
Description: Write an authorization module that takes a user, a project and an action and returns allowed or denied. It follows these rules: Org Admins can view everything and manage members; project leads can edit and publish updates and see drafts; stakeholders can view published updates and respond. Someone can be a lead on one project and a stakeholder on another. Cover every combination of role and action with unit tests.

## 15. Add existing org members to a project
Goal: A project lead can add members of the organization to their project.
Description: On the project page, a project lead or Org Admin can pick existing org members and add them as `stakeholder` or `lead` (in the `project_member` table). Only users whose org role is `admin` or `lead` can be made project leads. A project can have several leads, all with equal rights.

## 16. Invite a new person to a project
Goal: A project lead can invite someone who isn't in the organization yet straight to their project.
Description: Add a nullable `project_id` column to Better Auth's `invitation` table. A project lead enters an email, and the invitation grants the org role `stakeholder` and, when accepted, also adds the person to the project as a stakeholder. If that email already belongs to an org member, add them to the project directly without sending an invitation.

## 17. Remove project members and archive projects
Goal: Leads can remove people from a project, and projects can be archived without losing history.
Description: Removing a project member sets `removed_at` on their `project_member` row, so they lose access but their past responses are kept. A project lead or Org Admin can archive a project (set `archived_at`); archived projects are hidden from the main list by default and become read-only. A project must always keep at least one active lead.

## 18. Write and save update drafts
Goal: A project lead can write an update and save it as a draft.
Description: Add an `update` table (`id`, `org_id`, `project_id`, `author_id`, `done_this_week`, `next_week`, `risks_blockers`, `published_at` nullable, `edited_at`, `edited_by`, timestamps). Build a form with the three fixed sections "Done this week", "Next week" and "Risks / blockers", saved as a draft (`published_at` is null). Only the project's leads can see and edit drafts, and any lead on the project can edit them.

## 19. Publish an update
Goal: A lead can publish a draft so the project's stakeholders can see it.
Description: Add a "Publish" action to a draft update; "Done this week" and "Next week" must be filled in. Publishing sets `published_at` and can't be undone. Published updates appear on the project page, newest first, with the author and date.

## 20. Show update history
Goal: Everyone on a project can browse its past published updates.
Description: On the project page, list all published updates (not drafts) newest first, with paging or "load more". Each item shows the date, the author, the three sections and a summary of its stakeholder ratings (counts of On track / At risk / Off track). Clicking an item opens a page for that update.

## 21. Edit published updates and keep previous versions
Goal: Leads can fix a published update, and the original content is kept.
Description: Add an `update_revision` table (`update_id`, `org_id`, `revision_number`, the three section fields, `edited_by`, `created_at`, unique on update and revision number). When a published update is edited, save its current content as a new revision first, then apply the change and set `edited_at` and `edited_by`. Show an "edited" marker on the update and a "previous versions" view listing each saved version.

## 22. Let stakeholders respond to updates
Goal: A stakeholder can rate an update and optionally add a comment.
Description: Add a `response` table (`id`, `org_id`, `update_id`, `user_id`, `rating` = `on_track`/`at_risk`/`off_track`, `comment` nullable, timestamps, unique on update and user). On a published update's page, a stakeholder picks a rating in one tap and can add a comment. Each stakeholder has one response per update, which they can change later.

## 23. Show responses on an update
Goal: Everyone on a project can see the feedback on each update.
Description: On a published update's page, show the rating counts and a list of responses (name, rating, comment, time, and an "edited" marker if it was changed). Leads also see which active stakeholders haven't responded yet. Make the list readable on mobile.

## 24. Create notifications when updates are published or answered
Goal: Publishing an update or submitting a response creates in-app notifications for the right people.
Description: Add a `notification` table (`id`, `org_id`, `recipient_id`, `type` = `update_posted`/`response_received`, `actor_id`, `project_id`, `update_id`, `response_id` nullable, `read_at` nullable, `created_at`, indexed on recipient and read_at). Publishing an update notifies every active stakeholder on the project, and a new response notifies all of the project's leads. Saving drafts and editing responses don't notify anyone; add tests for these rules.

## 25. Build the notification bell
Goal: Users see an unread badge and can open their notifications.
Description: Replace the placeholder bell in the top bar with a real one that shows the number of unread notifications for the active organization. The browser checks the count every 30–60 seconds (no live push in v1). Clicking the bell shows recent notifications that link to the update; opening one marks it read, and there's a "mark all as read" button.

## 26. Show unread counts for other organizations
Goal: Users in several organizations can tell when another organization needs their attention.
Description: In the organization switcher, show a small unread badge next to each organization other than the active one, using the `notification` table's `org_id` and `read_at` columns. Update the counts with the same 30–60 second check as the bell. Hide the badges when the user belongs to only one organization.

## 27. Compute the weekly rating trend
Goal: A query that returns a project's stakeholder ratings grouped by week.
Description: Write a function that takes a project ID and returns one row per ISO calendar week of `update.published_at`, with the number of `on_track`, `at_risk` and `off_track` responses that week (published updates only). If a week has several updates, count all of their responses together. Cover weeks with no updates, ties and archived projects in unit tests.

## 28. Show the trend chart
Goal: Everyone on a project sees a week-by-week chart of stakeholder ratings.
Description: On the project page, add a Recharts stacked bar chart of the weekly counts of On track, At risk and Off track ratings, from a function that returns one row per ISO week. Include a legend, readable colors in light and dark mode, an empty state for projects with no ratings yet, and a layout that works at phone width.

## 29. Add development seed data
Goal: One command fills a local database with realistic sample data.
Description: Write a seed script that creates two organizations, users in all three roles (including one user who belongs to both organizations), several projects, a few weeks of published updates and drafts, responses and notifications. It must use the app's existing schema and be safe to run again (it clears the seeded data first). Document the command and sample logins in the README.

## 30. Deploy to Vercel and Neon
Goal: The app runs in production with migrations applied automatically.
Description: Create a Neon database and a Vercel project, and set the environment variables (database URL, Better Auth secret and URL). Apply database migrations during deployment, and make preview deployments use a separate Neon branch database. Document the deployment steps and environment variables in the README.

## 31. Check the app on mobile
Goal: Every main screen works well on a phone.
Description: Go through sign-up, the project list, the project page, writing an update, responding, notifications and the trend chart at 375px width and on a real phone browser. Fix layout overflow, tap targets smaller than 44px and unreadable text. List anything left over as new tasks.
