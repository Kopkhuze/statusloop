"use client";

import { useActionState, useState } from "react";

import {
  createOrganizationAction,
  type CreateOrganizationState,
} from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maxSlugLength, slugify } from "@/lib/slug";

export function CreateOrganizationForm({
  next,
  heading = "Create your organization",
}: {
  next: string;
  heading?: string;
}) {
  const [state, action, pending] = useActionState<
    CreateOrganizationState,
    FormData
  >(createOrganizationAction, null);
  const [name, setName] = useState(state?.name ?? "");
  const [slug, setSlug] = useState(state?.slug ?? "");
  // Suggest the slug from the name until the user edits it themselves.
  const [slugEdited, setSlugEdited] = useState(false);

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">{heading}</CardTitle>
        <CardDescription>
          Your organization holds your company&apos;s projects and people.
          You&apos;ll be its admin.
        </CardDescription>
      </CardHeader>
      <form action={action}>
        <input type="hidden" name="next" value={next} />
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              autoComplete="organization"
              className="h-11"
              maxLength={100}
              required
              value={name}
              aria-invalid={state?.field === "name" || undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (!slugEdited) {
                  setSlug(slugify(event.target.value));
                }
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="slug">URL</Label>
            <Input
              id="slug"
              name="slug"
              className="h-11"
              autoCapitalize="none"
              spellCheck={false}
              minLength={2}
              maxLength={maxSlugLength}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
              value={slug}
              aria-describedby="slug-hint"
              aria-invalid={state?.field === "slug" || undefined}
              onChange={(event) => {
                setSlug(event.target.value);
                setSlugEdited(true);
              }}
            />
            <p id="slug-hint" className="text-sm text-muted-foreground">
              Lowercase letters, numbers and hyphens.
            </p>
          </div>
          {state?.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" className="h-11 w-full" disabled={pending}>
            Create organization
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
