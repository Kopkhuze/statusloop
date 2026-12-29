import type { Metadata } from "next";
import { Suspense } from "react";

import { NewProjectForm } from "@/components/projects/new-project-form";
import { requireOrgPermission } from "@/lib/access";

export const metadata: Metadata = { title: "New project · Statusloop" };

export default function NewProjectPage() {
  return (
    <Suspense>
      <NewProject />
    </Suspense>
  );
}

async function NewProject() {
  // Stakeholders get the not-found page.
  await requireOrgPermission("project:create", "/projects/new");
  return <NewProjectForm />;
}
