import { BellIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

// Placeholder until real notifications arrive (#25).
export function NotificationBell() {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11"
      aria-label="Notifications"
    >
      <BellIcon className="size-5" />
    </Button>
  );
}
