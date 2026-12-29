import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Log in · Statusloop" };

export default function LoginPage() {
  // The form reads ?next= from the URL, so it renders at request time.
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  );
}
