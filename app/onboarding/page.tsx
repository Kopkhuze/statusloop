import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { CreateOrganizationForm } from "@/components/onboarding/create-organization-form";
import { getActiveOrganizationState } from "@/lib/session";
import { continueUrl, safeReturnTo, withNext } from "@/lib/return-to";

export const metadata: Metadata = {
  title: "Create your organization · Statusloop",
};

export default function OnboardingPage({
  searchParams,
}: PageProps<"/onboarding">) {
  return (
    <Suspense>
      <Onboarding searchParams={searchParams} />
    </Suspense>
  );
}

async function Onboarding({
  searchParams,
}: Pick<PageProps<"/onboarding">, "searchParams">) {
  const next = (await searchParams).next;
  const returnTo = safeReturnTo(typeof next === "string" ? next : null);

  const state = await getActiveOrganizationState(
    withNext("/onboarding", returnTo),
  );
  if (state !== "none") {
    // They already have an organization.
    redirect(continueUrl(returnTo));
  }
  return <CreateOrganizationForm next={returnTo} />;
}
