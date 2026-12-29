"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createOrganization } from "@/lib/organizations";
import { safeReturnTo } from "@/lib/return-to";

export type CreateOrganizationState = {
  field: "name" | "slug" | null;
  error: string;
  name: string;
  slug: string;
} | null;

export async function createOrganizationAction(
  _previous: CreateOrganizationState,
  form: FormData,
): Promise<CreateOrganizationState> {
  const name = String(form.get("name") ?? "");
  const slug = String(form.get("slug") ?? "");

  // Better Auth checks the session from the request headers.
  const result = await createOrganization(await headers(), { name, slug });
  if (!result.ok) {
    return { field: result.field, error: result.error, name, slug };
  }
  redirect(safeReturnTo(String(form.get("next") ?? "")));
}
