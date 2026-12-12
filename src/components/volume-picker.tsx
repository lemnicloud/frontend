import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SelectionCard } from "@/components/selection-card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** One choice in a VolumePicker: usually a volume, sometimes an alternative such as "Connect later". */
export type VolumePickerOption = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** A line under the label once chosen, such as the volume's size. */
  detail?: string;
  /** Why it can't be chosen. Set, the card is greyed out and the reason shows on hover. */
  unavailable?: string;
};

/** Picks a volume like the service form picks a runtime: a grid of compact cards, then the
    chosen one in full with the settings that follow it (children). Choices that can be picked
    come first, in the order given; unavailable ones follow, greyed out, like the forced Stay
    Current switch. */
export function VolumePicker({ options, value, onChange, label = "Volume", children }: { options: VolumePickerOption[]; value: string; onChange: (id: string) => void; label?: string; children?: ReactNode }) {
  const available = options.filter((o) => !o.unavailable);
  const unavailable = options.filter((o) => o.unavailable);
  const chosen = available.find((o) => o.id === value);
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-1.5" role="radiogroup" aria-label={label}>
        {available.map((o) => (
          <SelectionCard key={o.id} layout="inline" selected={value === o.id} onClick={() => onChange(o.id)} icon={<o.icon className={cn("size-7 shrink-0", value === o.id ? "text-primary" : "text-muted-foreground")} />} label={<span title={o.label}>{o.label}</span>} />
        ))}
        {unavailable.map((o) => (
          <Tooltip key={o.id}>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="block min-w-0 cursor-not-allowed focus-visible:outline-2 focus-visible:outline-ring">
                <span className="pointer-events-none block [&>button]:w-full">
                  <SelectionCard layout="inline" selected={false} disabled onClick={() => {}} icon={<o.icon className="size-7 shrink-0 text-muted-foreground" />} label={<span title={o.label}>{o.label}</span>} />
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{o.unavailable}</TooltipContent>
          </Tooltip>
        ))}
      </div>
      {chosen && (
        <div className="border border-primary/40 bg-primary/5 p-4" aria-live="polite">
          <div className="flex items-start gap-4">
            <chosen.icon className="size-11 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{chosen.label}</p>
              {chosen.detail && <p className="mt-1 text-sm text-muted-foreground">{chosen.detail}</p>}
            </div>
          </div>
          {children && <div className="mt-4 border-t border-dashed border-primary/30 pt-4">{children}</div>}
        </div>
      )}
    </div>
  );
}
