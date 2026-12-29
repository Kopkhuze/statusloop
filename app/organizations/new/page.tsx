import type { Metadata } from "next";
import { Suspense } from "react";

import { CreateOrganizationForm } from "@/components/onboarding/create-organization-form";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Create an organization · Statusloop",
};

export default function NewOrganizationPage() {
  return (
    <Suspense>
      <NewOrganization />
    </Suspense>
  );
}

async function NewOrganization() {
  await requireUser("/organizations/new");
  return <CreateOrganizationForm next="/" heading="Create an organization" />;
}
