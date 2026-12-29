import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign up · Statusloop" };

export default function SignUpPage() {
  // The form reads ?next= from the URL, so it renders at request time.
  return (
    <Suspense>
      <AuthForm mode="sign-up" />
    </Suspense>
  );
}
