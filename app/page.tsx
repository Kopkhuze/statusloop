import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { canInOrg, requireOrgAccess } from "@/lib/access";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <div className="space-y-2">
      <h1 className="font-heading text-2xl font-semibold">Statusloop</h1>
      <Suspense>
        <Welcome />
      </Suspense>
    </div>
  );
}

async function Welcome() {
  const access = await requireOrgAccess("/");
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        Welcome, {access.user.name}. Weekly project updates and stakeholder
        feedback, in one place.
      </p>
      {canInOrg(access, "project:create") && (
        <Link
          href="/projects/new"
          className={cn(buttonVariants(), "h-11 px-4")}
        >
          New project
        </Link>
      )}
    </div>
  );
}
