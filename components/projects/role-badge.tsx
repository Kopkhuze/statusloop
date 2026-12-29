import { cn } from "@/lib/utils";

const labels = { lead: "Lead", stakeholder: "Stakeholder", admin: "Admin" };

export function RoleBadge({
  role,
  className,
}: {
  role: keyof typeof labels;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground",
        className,
      )}
    >
      {labels[role]}
    </span>
  );
}
