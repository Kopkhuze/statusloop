"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { switchOrganization } from "@/lib/organizations";

export async function switchOrganizationAction(
  organizationId: string,
): Promise<{ error: string } | void> {
  const result = await switchOrganization(await headers(), organizationId);
  if (!result.ok) {
    return { error: result.error };
  }
  // Every page shows the active organization's data, so drop all cached
  // pages and start again from home.
  revalidatePath("/", "layout");
  redirect("/");
}
