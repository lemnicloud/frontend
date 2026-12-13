import { Globe } from "lucide-react";
import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";
import { cn } from "@/lib/utils";

// The full dynamic icon catalog is only needed for operator-defined traffic controls.
const names = new Set<string>(iconNames);

export default function TrafficIcon({ name, active }: { name: string; active: boolean }) {
  if (!names.has(name)) return <Globe className="size-4 shrink-0 text-muted-foreground" />;
  return <DynamicIcon name={name as IconName} className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />;
}
