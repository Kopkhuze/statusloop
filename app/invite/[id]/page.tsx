import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";

import { AcceptInvitation } from "@/components/members/accept-invitation";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { invitePath } from "@/lib/invite-path";
import { getInvitationForUser } from "@/lib/invitations";
import { withNext } from "@/lib/return-to";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Invitation · Statusloop" };

const roleLabels = {
  admin: "an admin",
  lead: "a lead",
  stakeholder: "a stakeholder",
};

export default function InvitePage({ params }: PageProps<"/invite/[id]">) {
  return (
    <Card className="mx-auto w-full max-w-md">
      <Suspense>
        <Invitation params={params} />
      </Suspense>
    </Card>
  );
}

async function Invitation({
  params,
}: Pick<PageProps<"/invite/[id]">, "params">) {
  const { id } = await params;
  const user = await getCurrentUser();

  // Logged-out visitors learn nothing about the invitation until they sign in
  // as its recipient.
  if (!user) {
    const here = invitePath(id);
    return (
      <>
        <CardHeader>
          <CardTitle className="text-xl">You&apos;re invited</CardTitle>
          <CardDescription>
            You&apos;ve been invited to join an organization on Statusloop. Sign
            up or log in with the email address the invitation was sent to.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Link
            href={withNext("/sign-up", here)}
            className={cn(buttonVariants(), "h-11")}
          >
            Sign up
          </Link>
          <Link
            href={withNext("/login", here)}
            className={cn(buttonVariants({ variant: "outline" }), "h-11")}
          >
            Log in
          </Link>
        </CardContent>
      </>
    );
  }

  const invitation = await getInvitationForUser(await headers(), id);
  if (invitation.status === "unavailable") {
    return (
      <CardHeader>
        <CardTitle className="text-xl">
          This invitation can&apos;t be used
        </CardTitle>
        <CardDescription>
          It has expired, been canceled or already been accepted. Ask an admin
          of the organization for a new link.
        </CardDescription>
      </CardHeader>
    );
  }
  if (invitation.status === "wrong-account") {
    return (
      <CardHeader>
        <CardTitle className="text-xl">
          This invitation is for someone else
        </CardTitle>
        <CardDescription>
          You&apos;re logged in as {user.email}, but the invitation was sent to
          a different email address. Log out and sign in with that address to
          accept it.
        </CardDescription>
      </CardHeader>
    );
  }
  return (
    <>
      <CardHeader>
        <CardTitle className="text-xl break-words">
          Join {invitation.organizationName}
        </CardTitle>
        <CardDescription>
          You&apos;ve been invited to join as {roleLabels[invitation.role]}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AcceptInvitation invitationId={id} />
      </CardContent>
    </>
  );
}
