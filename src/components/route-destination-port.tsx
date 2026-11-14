import { useId } from "react";
import { LockKeyhole } from "lucide-react";
import type { Service } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { portLabel } from "@/components/service-ports";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Other services have one reachable destination, so show it as a locked control. */
export function DestinationPortSelect({ target, slot, own, onChange, disabled, id }: { target: Pick<Service, "port" | "additional_ports">; slot: number; own: boolean; onChange: (slot: number) => void; disabled?: boolean; id?: string }) {
  const hint = useId();
  const slots = own ? (target.additional_ports ?? []).map((p) => p.slot) : [0];
  const value = own ? slots.includes(slot) ? String(slot) : "" : "0";
  const choiceLabel = (slot: number) => {
    if (!own) return portLabel(target, 0);
    const port = target.additional_ports?.find((port) => port.slot === slot);
    return port ? `${port.label || `Port ${slot}`} · ${port.port}` : "Choose additional port";
  };
  return <div className="grid min-w-0 gap-1.5">
    <Select value={value} onValueChange={(value) => onChange(Number(value))} disabled={disabled || !own || slots.length === 0}>
      <SelectTrigger id={id} aria-label="Destination port" aria-describedby={!own ? hint : undefined} className={cn("w-full", !own && "border-dashed bg-muted/60 text-muted-foreground disabled:opacity-100")}>
        <SelectValue placeholder={own ? slots.length ? "Choose additional port" : "No additional ports" : "Primary port"}>{value !== "" ? choiceLabel(Number(value)) : undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent>{slots.map((slot) => <SelectItem key={slot} value={String(slot)}>{choiceLabel(slot)}</SelectItem>)}</SelectContent>
    </Select>
    {own && slots.length === 0 && <p className="text-xs text-muted-foreground">Add an additional port to route to this service. Primary already receives unmatched traffic.</p>}
    {!own && <p id={hint} className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground"><LockKeyhole className="mt-0.5 size-3 shrink-0" />Only the primary port can be reached on another service.</p>}
  </div>;
}
