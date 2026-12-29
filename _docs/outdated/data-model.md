# Statusloop — v1 Data Model

_Last updated: 2026-12-29_

Describes the entities, fields, relationships and rules for v1. Stack context: PostgreSQL + Drizzle, Better Auth with the organization plugin (see [plan.md](plan.md)).

## Overview

```
Organization ─┬─< Membership >── User
              ├─< Invitation
              └─< Project ─┬─< ProjectMember >── User
                           └─< Update ─┬─< Response >── User
                                       └─< UpdateRevision

User ──< Notification
```

`─<` = one-to-many. Every tenant-owned table carries `org_id`, and every query is scoped by it.

## Entities

### Organization
A customer company. Managed by Better Auth's organization plugin.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| name | text | |
| slug | text | Unique; used in URLs |
| created_at | timestamp | |

### User
A person with a login. Managed by Better Auth (its `session`, `account` and `verification` tables are also created, but are not covered here).

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| name | text | |
| email | text | Unique, global |
| email_verified | boolean | |
| created_at | timestamp | |

A user is global. Their link to a company is through Membership. A user can belong to several organizations. The session stores the organization they're currently working in (Better Auth's `activeOrganizationId`), and the UI offers an org switcher.

### Membership
Connects a user to an organization and gives them their org-level role. Better Auth's `member` table.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| user_id | → User | |
| role | enum | `admin`, `lead`, `stakeholder` |
| created_at | timestamp | |

- Unique on (org_id, user_id). One membership per org. A user in several orgs has one row in each, and the roles can differ.
- The org-level role decides what someone can do across the organization: Admins manage users, and Admins and Leads can create projects. What someone can do on a particular project comes from `ProjectMember.project_role`.
- Better Auth defaults to `owner` / `admin` / `member`. v1 configures custom roles `admin` / `lead` / `stakeholder` through its access-control settings.

### Invitation
A pending invite to join an organization. Better Auth's `invitation` table, extended with an optional project.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| email | text | |
| role | enum | Role to grant on acceptance |
| project_id | → Project, nullable | Extension: when a Lead invites a stakeholder to a project, accepting also adds them to that project |
| inviter_id | → User | |
| status | enum | `pending`, `accepted`, `canceled`, `expired` |
| expires_at | timestamp | |

v1 sends no email: the app shows the inviter a link to copy and share, and the invitation must be accepted by an account with the invited email.

If the invited email already belongs to a member of the org, the Lead adds them to the project directly (ProjectMember), without an Invitation.

### Project

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| name | text | |
| description | text, nullable | |
| created_by | → User | The Lead who created it |
| archived_at | timestamp, nullable | Archive instead of delete, so history is kept |
| created_at | timestamp | |

### ProjectMember
Who can see a project, and in what capacity.

| Field | Type | Notes |
|-------|------|-------|
| project_id | → Project | |
| user_id | → User | |
| org_id | → Organization | Kept for scoping |
| project_role | enum | `lead`, `stakeholder` |
| added_at | timestamp | |
| removed_at | timestamp, nullable | Removing someone keeps their past responses |

- Unique on (project_id, user_id).
- The project's creator is added automatically as `lead`.
- A project can have several leads. All leads have equal rights on it: posting and editing updates, and managing stakeholders.
- The same person can be a `lead` on one project and a `stakeholder` on another in the same org. Only users whose org role is `admin` or `lead` can be given `project_role = lead`. Anyone in the org can be a `stakeholder`.

### Update
A weekly update in the fixed three-section template.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| project_id | → Project | |
| author_id | → User | Must be a project lead |
| done_this_week | text | Required to publish |
| next_week | text | Required to publish |
| risks_blockers | text | May be empty |
| published_at | timestamp, nullable | Null = draft. Once set, stakeholders can see the update and are notified |
| edited_at | timestamp, nullable | Set when a published update is edited; drives the "edited" marker |
| edited_by | → User, nullable | Lead who made the latest edit |
| created_at / updated_at | timestamp | |

- Index on (project_id, published_at) for the history view.
- **Drafts:** only the project's leads can see them. Drafts never trigger notifications and aren't shown in history or the trend chart. Any lead on the project can edit a draft.
- **Editing after publishing:** before a published update is changed, its current content is saved as an UpdateRevision. Then `edited_at` and `edited_by` are set. Responses stay attached to the update.
- There is no fixed schedule. The trend chart groups updates by the calendar week (ISO week) of `published_at`.

### UpdateRevision
A saved copy of a published update from before an edit. Used for the "view previous versions" history.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| update_id | → Update | |
| revision_number | integer | 1 = the original published version |
| done_this_week | text | Copy of the content before the edit |
| next_week | text | |
| risks_blockers | text | |
| edited_by | → User | Lead whose edit replaced this version |
| created_at | timestamp | When this version was replaced |

- Unique on (update_id, revision_number).
- Edits to drafts aren't saved as revisions.

### Response
A stakeholder's feedback on one update.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| update_id | → Update | |
| user_id | → User | |
| rating | enum | `on_track`, `at_risk`, `off_track` — required |
| comment | text, nullable | Optional free text |
| created_at / updated_at | timestamp | |

- Unique on (update_id, user_id): one response per stakeholder per update. Stakeholders can edit theirs.

### Notification
One row per recipient per event.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| recipient_id | → User | |
| type | enum | `update_posted`, `response_received` |
| actor_id | → User | Who caused it |
| project_id | → Project | |
| update_id | → Update | |
| response_id | → Response, nullable | Set for `response_received` |
| read_at | timestamp, nullable | Null = unread |
| created_at | timestamp | |

- Index on (recipient_id, read_at) so checking the unread count stays fast.
- An update is published (`published_at` goes from null to a time): notify every active stakeholder on the project. Saving a draft sends nothing.
- A response is submitted: notify all of the project's leads. Editing a response doesn't send a new notification.
- Notifications belong to an org. The bell shows the active org's unread count, and the org switcher can show a badge for unread notifications in other orgs.

## Permissions

| Action | Org Admin | Lead | Stakeholder |
|--------|:---------:|:----:|:-----------:|
| Manage org users and roles | ✓ | | |
| Create a project | ✓ | ✓ | |
| Invite / remove project stakeholders | ✓ | ✓ (own projects) | |
| Create / edit drafts, publish, edit published updates | | ✓ (own projects) | |
| View a project, its published updates, history and previous versions | ✓ (all) | ✓ (own projects) | ✓ (projects they're on) |
| View drafts | | ✓ (own projects) | |
| Submit / edit a response | | | ✓ (projects they're on) |
| See the trend chart | ✓ | ✓ | ✓ (projects they're on) |

"Own projects" means projects where the user is a ProjectMember with `project_role = lead`. The columns show what someone is doing on a given project. One person can be in the Lead column for one project and the Stakeholder column for another.

## Trend chart

For each project, using published updates only and grouping by ISO week of `Update.published_at`, count the On track / At risk / Off track ratings and show them as a stacked bar chart, or as a line chart of the share for each rating. If a week has more than one update, the ratings from all of them are counted together for that week.

## Resolved decisions

| # | Question | Decision |
|---|----------|----------|
| 1 | Can one person have different roles on different projects in the same org? | Yes. The role on each project comes from `ProjectMember.project_role`. Only org Admins and Leads can be project leads |
| 2 | Drafts before publishing? | Yes. `Update.published_at` is null while it's a draft, and only leads see drafts |
| 3 | Editing after publishing | Allowed, with an "edited" marker (`edited_at`) and previous versions kept in UpdateRevision |
| 4 | Several leads per project? | Yes, all with equal rights |
| 5 | One user in several orgs? | Yes. One Membership per org, the session remembers the active org, and the UI has an org switcher |
