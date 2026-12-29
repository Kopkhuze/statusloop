import { Suspense } from "react";

import { requireActiveOrganization } from "@/lib/session";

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
  const { user } = await requireActiveOrganization("/");
  return (
    <p className="text-muted-foreground">
      Welcome, {user.name}. Weekly project updates and stakeholder feedback, in
      one place.
    </p>
  );
}
