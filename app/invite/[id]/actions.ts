"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { acceptInvitation } from "@/lib/invitations";

export async function acceptInvitationAction(
  invitationId: string,
): Promise<{ error: string } | void> {
  const result = await acceptInvitation(await headers(), invitationId);
  if (!result.ok) {
    return { error: result.error };
  }
  // They're now in the organization, and it's active.
  revalidatePath("/", "layout");
  redirect("/");
}
