import { randomUUID } from "node:crypto";

import { and, eq, inArray, like } from "drizzle-orm";

import { db } from "@/db";
import {
  member,
  notification,
  organization,
  project,
  projectMember,
  projectUpdate,
  response,
  updateRevision,
  user,
} from "@/db/schema";
import { forOrganization } from "@/db/scoped";
import { auth } from "@/lib/auth";
import type { OrgRole } from "@/lib/org-roles";
import type { ProjectRole } from "@/lib/permissions";
import type { Rating } from "@/lib/ratings";

// Sample data for local development: two organizations, people in every
// role, projects with a few weeks of updates, responses and notifications.
// Everything seeded is recognisable by its email domain and organization
// slugs, so running it again removes the old copy first.

export const seedPassword = "statusloop-demo";
export const seedEmailDomain = "seed.statusloop.test";
const orgSlugs = ["seed-acme", "seed-globex"];

const people = {
  ada: { name: "Ada Admin", email: "ada" },
  leo: { name: "Leo Lead", email: "leo" },
  lia: { name: "Lia Lead", email: "lia" },
  sam: { name: "Sam Stakeholder", email: "sam" },
  sky: { name: "Sky Stakeholder", email: "sky" },
  remy: { name: "Remy Removed", email: "remy" },
  max: { name: "Max Multi", email: "max" },
  gina: { name: "Gina Admin", email: "gina" },
  gus: { name: "Gus Stakeholder", email: "gus" },
} as const;
type Person = keyof typeof people;

export const seedLogins = Object.values(people).map((p) => ({
  name: p.name,
  email: `${p.email}@${seedEmailDomain}`,
}));

const organizations: {
  slug: string;
  name: string;
  members: [Person, OrgRole][];
  projects: {
    name: string;
    description: string;
    members: [Person, ProjectRole][];
    removed?: Person[];
    archived?: boolean;
    weeks: number;
    drafts?: number;
  }[];
}[] = [
  {
    slug: "seed-acme",
    name: "Acme Corp",
    members: [
      ["ada", "admin"],
      ["leo", "lead"],
      ["lia", "lead"],
      ["sam", "stakeholder"],
      ["sky", "stakeholder"],
      ["remy", "stakeholder"],
      ["max", "stakeholder"],
    ],
    projects: [
      {
        name: "Website relaunch",
        description: "Move the marketing site to the new design system.",
        members: [
          ["leo", "lead"],
          ["lia", "lead"],
          ["sam", "stakeholder"],
          ["sky", "stakeholder"],
          ["max", "stakeholder"],
          ["remy", "stakeholder"],
        ],
        removed: ["remy"],
        weeks: 6,
        drafts: 1,
      },
      {
        name: "Mobile app",
        description: "A phone app for field teams.",
        members: [
          ["leo", "lead"],
          ["sam", "stakeholder"],
          ["sky", "stakeholder"],
        ],
        weeks: 4,
        drafts: 1,
      },
      {
        name: "Office move",
        description: "Moving to the new office. Finished in the autumn.",
        members: [
          ["lia", "lead"],
          ["sky", "stakeholder"],
        ],
        archived: true,
        weeks: 3,
      },
    ],
  },
  {
    slug: "seed-globex",
    name: "Globex",
    members: [
      ["gina", "admin"],
      ["max", "lead"],
      ["gus", "stakeholder"],
    ],
    projects: [
      {
        name: "Data platform",
        description: "One warehouse for every team's reporting.",
        members: [
          ["max", "lead"],
          ["gus", "stakeholder"],
          ["gina", "stakeholder"],
        ],
        weeks: 5,
        drafts: 1,
      },
      {
        name: "Hiring plan",
        description: "Grow the engineering team by six people.",
        members: [
          ["gina", "lead"],
          ["gus", "stakeholder"],
        ],
        weeks: 2,
      },
    ],
  },
];

const doneLines = [
  "Finished the design review with the brand team.",
  "Shipped the first version to internal testers.",
  "Closed out the open questions from last week.",
  "Fixed the slow page loads reported by support.",
  "Agreed the scope for the next milestone.",
  "Migrated the remaining data from the old system.",
];
const nextLines = [
  "Start user testing with five customers.",
  "Prepare the launch checklist.",
  "Review the budget with finance.",
  "Plan the rollout to the second region.",
  "Write the handover notes for support.",
];
const riskLines = [
  "",
  "Waiting on legal sign-off for the new terms.",
  "",
  "One engineer is out next week.",
  "Vendor delivery may slip by a week.",
];
const comments = [
  "Looks good, thanks for the update.",
  "Can we talk about the timeline on Thursday?",
  "Worried about the vendor delay.",
  "",
  "",
];

/** A repeatable pseudo-random sequence, so every run seeds the same data. */
function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

/** Removes everything a previous run seeded. */
export async function clearSeed() {
  const orgs = await db
    .select({ id: organization.id })
    .from(organization)
    .where(inArray(organization.slug, orgSlugs));
  if (orgs.length) {
    // Deleting the organizations removes their projects, updates, responses,
    // notifications and memberships.
    await db.delete(organization).where(
      inArray(
        organization.id,
        orgs.map((o) => o.id),
      ),
    );
  }
  await db.delete(user).where(like(user.email, `%@${seedEmailDomain}`));
}

export async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production.");
  }
  await clearSeed();
  const random = sequence(42);
  const pick = <T>(items: readonly T[]) =>
    items[Math.floor(random() * items.length)];

  // People sign up through Better Auth, so their passwords work.
  const ids = {} as Record<Person, string>;
  for (const [key, person] of Object.entries(people) as [
    Person,
    (typeof people)[Person],
  ][]) {
    const created = await auth.api.signUpEmail({
      body: {
        name: person.name,
        email: `${person.email}@${seedEmailDomain}`,
        password: seedPassword,
      },
    });
    ids[key] = created.user.id;
  }

  const thisMonday = new Date();
  thisMonday.setUTCHours(9, 0, 0, 0);
  thisMonday.setUTCDate(
    thisMonday.getUTCDate() - ((thisMonday.getUTCDay() + 6) % 7),
  );
  const weeksAgo = (weeks: number, hours = 0) =>
    new Date(thisMonday.getTime() - weeks * 7 * 86_400_000 + hours * 3_600_000);
  const oneWeekAgo = weeksAgo(1);

  for (const org of organizations) {
    const orgId = randomUUID();
    await db
      .insert(organization)
      .values({ id: orgId, name: org.name, slug: org.slug });
    const scoped = forOrganization(orgId);
    await scoped.insert(
      member,
      org.members.map(([person, role]) => ({
        id: randomUUID(),
        userId: ids[person],
        role,
      })),
    );

    for (const spec of org.projects) {
      const leads = spec.members
        .filter(([, role]) => role === "lead")
        .map(([person]) => ids[person]);
      const stakeholders = spec.members
        .filter(([, role]) => role === "stakeholder")
        .map(([person]) => person);
      const [created] = await scoped
        .insert(project, {
          name: spec.name,
          description: spec.description,
          createdBy: leads[0],
          archivedAt: spec.archived ? weeksAgo(0, -48) : null,
          createdAt: weeksAgo(spec.weeks + 1),
        })
        .returning({ id: project.id });
      const projectId = created.id;
      await scoped.insert(
        projectMember,
        spec.members.map(([person, projectRole]) => ({
          projectId,
          userId: ids[person],
          projectRole,
          addedAt: weeksAgo(spec.weeks + 1),
        })),
      );

      for (let week = spec.weeks; week >= 1; week--) {
        const publishedAt = weeksAgo(week - 1, 1 + Math.floor(random() * 30));
        if (publishedAt > new Date()) {
          continue;
        }
        const author = pick(leads);
        const [update] = await scoped
          .insert(projectUpdate, {
            projectId,
            authorId: author,
            doneThisWeek: pick(doneLines),
            nextWeek: pick(nextLines),
            risksBlockers: pick(riskLines),
            publishedAt,
            createdAt: publishedAt,
          })
          .returning({ id: projectUpdate.id });

        // Each published update notifies its stakeholders.
        const read = (at: Date) => (at < oneWeekAgo ? at : null);
        await scoped.insert(
          notification,
          stakeholders.map((person) => ({
            recipientId: ids[person],
            type: "update_posted",
            actorId: author,
            projectId,
            updateId: update.id,
            createdAt: publishedAt,
            readAt: read(publishedAt),
          })),
        );

        // Most stakeholders respond; the newest update is still waiting on
        // some of them.
        for (const person of stakeholders) {
          if (week === 1 && random() < 0.5) {
            continue;
          }
          const roll = random();
          const rating: Rating =
            roll < 0.6 ? "on_track" : roll < 0.85 ? "at_risk" : "off_track";
          const at = new Date(
            publishedAt.getTime() + (2 + Math.floor(random() * 40)) * 3_600_000,
          );
          const respondedAt = at > new Date() ? new Date() : at;
          const [answer] = await scoped
            .insert(response, {
              updateId: update.id,
              userId: ids[person],
              rating,
              comment: pick(comments) || null,
              createdAt: respondedAt,
              updatedAt: respondedAt,
            })
            .returning({ id: response.id });
          await scoped.insert(
            notification,
            leads.map((recipientId) => ({
              recipientId,
              type: "response_received",
              actorId: ids[person],
              projectId,
              updateId: update.id,
              responseId: answer.id,
              createdAt: respondedAt,
              readAt: read(respondedAt),
            })),
          );
        }

        // The oldest update on the first project was edited once.
        if (week === spec.weeks && spec === org.projects[0]) {
          const editor = leads[leads.length - 1];
          await scoped.insert(updateRevision, {
            updateId: update.id,
            revisionNumber: 1,
            doneThisWeek: "Started the design review.",
            nextWeek: "Finish the design review.",
            risksBlockers: "",
            editedBy: editor,
            createdAt: new Date(publishedAt.getTime() + 3_600_000),
          });
          await scoped.update(
            projectUpdate,
            {
              editedAt: new Date(publishedAt.getTime() + 3_600_000),
              editedBy: editor,
            },
            eq(projectUpdate.id, update.id),
          );
        }
      }

      for (let i = 0; i < (spec.drafts ?? 0); i++) {
        await scoped.insert(projectUpdate, {
          projectId,
          authorId: leads[0],
          doneThisWeek: pick(doneLines),
          nextWeek: "",
          risksBlockers: "",
        });
      }

      // People removed after they'd responded keep their responses.
      for (const person of spec.removed ?? []) {
        await scoped.update(
          projectMember,
          { removedAt: weeksAgo(0, -72) },
          and(
            eq(projectMember.projectId, projectId),
            eq(projectMember.userId, ids[person]),
          ),
        );
      }
    }
  }
}
