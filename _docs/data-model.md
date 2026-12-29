# Weekly Project Feedback Tool — v1 Data Model

_Last updated: 2026-12-28_

Describes the entities, fields, relationships and rules for v1. Stack context: PostgreSQL + Drizzle, Better Auth with the organization plugin (see [plan.md](plan.md)).

## Overview

```
Organization ─┬─< Membership >── User
              ├─< Invitation
              └─< Project ─┬─< ProjectMember >── User
                           └─< Update ──< Response >── User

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

A user is global. Their link to a company is through Membership.

### Membership
Connects a user to an organization and gives them their org-level role. Better Auth's `member` table.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| user_id | → User | |
| role | enum | `admin`, `lead`, `stakeholder` |
| created_at | timestamp | |

- Unique on (org_id, user_id).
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

### Update
A weekly update in the fixed three-section template.

| Field | Type | Notes |
|-------|------|-------|
| id | id | |
| org_id | → Organization | |
| project_id | → Project | |
| author_id | → User | Must be a project lead |
| done_this_week | text | Required |
| next_week | text | Required |
| risks_blockers | text | May be empty |
| published_at | timestamp | When stakeholders can see it and are notified |
| created_at / updated_at | timestamp | |

- Index on (project_id, published_at) for the history view.
- There is no fixed schedule. The trend chart groups updates by the calendar week (ISO week) of `published_at`.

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
- An update is posted: notify every active stakeholder on the project.
- A response is submitted: notify the project's leads. Editing a response doesn't send a new notification.

## Permissions

| Action | Org Admin | Lead | Stakeholder |
|--------|:---------:|:----:|:-----------:|
| Manage org users and roles | ✓ | | |
| Create a project | ✓ | ✓ | |
| Invite / remove project stakeholders | ✓ | ✓ (own projects) | |
| Post / edit an update | | ✓ (own projects) | |
| View a project, its updates and its history | ✓ (all) | ✓ (own projects) | ✓ (projects they're on) |
| Submit / edit a response | | | ✓ (projects they're on) |
| See the trend chart | ✓ | ✓ | ✓ (projects they're on) |

"Own projects" means projects where the user is a ProjectMember with `project_role = lead`.

## Trend chart

For each project, by ISO week of `Update.published_at`, count the On track / At risk / Off track ratings and show them as a stacked bar chart, or as a line chart of the share for each rating. If a week has more than one update, the ratings from all of them are counted together for that week.

## Open questions

1. **Roles across projects:** can one person be a Lead on one project and a Stakeholder on another in the same org? The model allows it through `project_role`; the org-level role would then only control who can create projects.
2. **Drafts:** do Leads need to save an update as a draft before publishing? If so, make `published_at` nullable (null = draft).
3. **Editing after publishing:** if a Lead edits an update after stakeholders have responded, show an "edited" marker and/or keep the previous versions?
4. **Several leads per project:** allowed? The model supports it.
5. **Belonging to several orgs:** one user in more than one organization (for example, a consultant). Better Auth supports this; the UI would need an org switcher.
