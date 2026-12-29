"use client";

import { useActionState } from "react";

import {
  createProjectAction,
  type CreateProjectState,
} from "@/app/projects/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  maxProjectDescriptionLength,
  maxProjectNameLength,
} from "@/lib/project-limits";

export function NewProjectForm() {
  const [state, action, pending] = useActionState<CreateProjectState, FormData>(
    createProjectAction,
    null,
  );

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader>
        <CardTitle className="text-xl">New project</CardTitle>
      </CardHeader>
      <form action={action}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              className="h-11"
              maxLength={maxProjectNameLength}
              required
              defaultValue={state?.name}
              aria-invalid={state?.field === "name" || undefined}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">
              Description{" "}
              <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="description"
              name="description"
              rows={4}
              maxLength={maxProjectDescriptionLength}
              defaultValue={state?.description}
              aria-invalid={state?.field === "description" || undefined}
            />
          </div>
          {state?.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" className="h-11 w-full" disabled={pending}>
            Create project
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
