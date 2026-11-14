import { useId, type ReactNode } from "react";
import { ArrowDown, ArrowRight, Trash2 } from "lucide-react";
import type { Service } from "@/lib/pb";
import { routePath, type CreationRoute } from "@/lib/service-traffic";
import { cn } from "@/lib/utils";
import { DestinationPortSelect } from "@/components/route-destination-port";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type RouteTarget = Pick<Service, "id" | "name" | "port" | "additional_ports">;

/** The same path → destination card for creation, saved rules, and adding a rule. */
export function RouteRuleCard({ rule, index, targets, ownId, onChange, onRemove, disabled, host, actions }: { rule: CreationRoute; index: number; targets: RouteTarget[]; ownId: string; onChange?: (patch: Partial<CreationRoute>) => void; onRemove?: () => void; disabled?: boolean; host?: string; actions?: ReactNode }) {
  const id = useId();
  const editable = !!onChange;
  const target = targets.find((service) => service.id === rule.target);
  const choices = targets.filter((service) => service.id !== ownId || (service.additional_ports ?? []).length > 0);
  const path = routePath(rule.path);
  const incoming = rule.exact ? path : `${path}/…`;
  const outgoing = rule.strip_path ? rule.exact ? "/" : "/…" : incoming;
  const port = target?.additional_ports?.find((port) => port.slot === rule.target_port);
  const portText = !rule.target_port ? `Primary · ${target?.port ?? "…"}` : port ? `${port.label || `Port ${port.slot}`} · ${port.port}` : `Port ${rule.target_port}`;
  const pathStyle = "flex min-h-8 items-center overflow-hidden border border-primary/25 bg-primary/3 px-2.5 font-mono text-sm text-primary";
  return <div className={cn("overflow-hidden border bg-background shadow-xs", editable && "border-primary/30")}>
    <div className="flex items-center justify-between gap-2 border-b bg-muted/20 px-3 py-2"><div className="flex items-center gap-2"><span className="font-mono text-[10px] text-primary">{String(index + 1).padStart(2, "0")}</span><span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{editable ? "New path rule" : "Path rule"}</span></div>{onRemove && <Button type="button" variant="ghost" size="icon" className="size-6 text-muted-foreground hover:text-destructive" aria-label={editable ? `Remove route ${index + 1}` : `Remove the route for ${rule.path}`} onClick={onRemove} disabled={disabled}><Trash2 className="size-3.5" /></Button>}</div>
    <div className="grid items-start gap-3 p-3 @3xl:grid-cols-[minmax(0,0.8fr)_1.5rem_minmax(0,1.5fr)] @3xl:gap-4 @3xl:p-4">
      <div className="grid min-w-0 gap-2"><Label htmlFor={editable ? `${id}-path` : undefined} className="text-[10px] uppercase tracking-wider text-muted-foreground">When the path matches</Label>{editable ? <Input id={`${id}-path`} className="border-primary/25 bg-primary/3 font-mono text-primary" placeholder="/events" value={rule.path} onChange={(e) => onChange({ path: e.target.value })} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} /> : host ? <a href={`https://${host}${rule.exact ? path : `${path}/`}`} target="_blank" rel="noreferrer" className={cn(pathStyle,"underline-offset-4 hover:underline")}><span className="truncate">{path}</span></a> : <p className={pathStyle}><span className="truncate">{path}</span></p>}</div>
      <div className="flex items-center justify-center text-primary/50 @3xl:pt-7" aria-hidden="true"><ArrowDown className="size-4 @3xl:hidden" /><ArrowRight className="hidden size-4 @3xl:block" /></div>
      <div className="grid min-w-0 items-start gap-3 @xl:grid-cols-2">
        <div className="grid min-w-0 gap-2"><Label htmlFor={editable ? `${id}-target` : undefined} className="text-[10px] uppercase tracking-wider text-muted-foreground">Send to service</Label>{editable ? <Select value={choices.some((service) => service.id === rule.target) ? rule.target : ""} onValueChange={(value) => onChange({ target: value, target_port: value === ownId ? targets.find((service) => service.id === ownId)?.additional_ports?.[0]?.slot ?? -1 : 0 })} disabled={disabled}><SelectTrigger id={`${id}-target`} className="w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{choices.map((service) => <SelectItem key={service.id} value={service.id}>{service.name}{service.id === ownId ? " · this service" : ""}</SelectItem>)}</SelectContent></Select> : <p className="flex min-h-8 items-center border bg-muted/10 px-2.5 text-sm"><span className="truncate">{target?.name ?? "…"}</span></p>}</div>
        <div className="grid min-w-0 gap-2"><Label htmlFor={editable ? `${id}-port` : undefined} className="text-[10px] uppercase tracking-wider text-muted-foreground">On port</Label>{editable ? target ? <DestinationPortSelect id={`${id}-port`} target={target} slot={rule.target_port} own={rule.target === ownId} onChange={(target_port) => onChange({ target_port })} disabled={disabled} /> : <p className="py-2 text-xs text-muted-foreground">Choose a destination service.</p> : <p className="flex min-h-8 items-center border bg-muted/10 px-2.5 font-mono text-xs"><span className="truncate">{portText}</span></p>}</div>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t bg-muted/10 px-3 py-2.5 @3xl:px-4">
      {editable ? <><div role="group" aria-label={`Match behavior for route ${index + 1}`} className="inline-flex border bg-background p-0.5">{[false,true].map((exact) => <button key={String(exact)} type="button" disabled={disabled} aria-pressed={rule.exact === exact} onClick={() => onChange({ exact })} className={cn("px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", rule.exact === exact ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>{exact ? "Exact" : "Prefix"}</button>)}</div><Label className="flex items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={rule.strip_path} onCheckedChange={(value) => onChange({ strip_path: value === true })} disabled={disabled} />Strip path</Label></> : <><span className="border border-primary/15 bg-primary/8 px-2 py-1 text-[11px] font-medium text-primary">{rule.exact ? "Exact" : "Prefix"}</span><span className="text-xs text-muted-foreground">{rule.strip_path ? "Strip path" : "Keep path"}</span></>}
      {rule.path.trim() && <span className="ml-auto inline-flex max-w-full items-center gap-1.5 overflow-hidden font-mono text-[10px] text-muted-foreground"><span className="truncate">{incoming}</span><ArrowRight className="size-3 shrink-0" /><span className="truncate">{outgoing}</span></span>}
      {actions}
    </div>
  </div>;
}
