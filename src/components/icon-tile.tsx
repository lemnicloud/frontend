import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A small pixel-cornered icon, the same mark used on the landing page. */
export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("icon-tile pixel-corners inline-flex size-9 shrink-0 items-center justify-center bg-primary/10 text-primary", className)} aria-hidden>
      <Icon className="size-4.5" />
    </span>
  );
}
