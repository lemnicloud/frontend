import { useId, type ReactNode } from "react";
import { ArrowRight, ExternalLink, Scissors, Trash2 } from "lucide-react";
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

const kicker = "font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground";

/** The same path → destination row for creation, saved rules, and adding a rule. */
export function RouteRuleCard({ rule, index, targets, ownId, onChange, onRemove, disabled, host, actions }: { rule: CreationRoute; index: number; targets: RouteTarget[]; ownId: string; onChange?: (patch: Partial<CreationRoute>) => void; onRemove?: () => void; disabled?: boolean; host?: string; actions?: ReactNode }) {
  const id = useId();
  const editable = !!onChange;
  const target = targets.find((service) => service.id === rule.target);
  const choices = targets.filter((service) => service.id !== ownId || (service.additional_ports ?? []).length > 0);
  const path = routePath(rule.path);
  const incoming = rule.exact ? path : `${path}/*`;
  const outgoing = rule.strip_path ? rule.exact ? "/" : "/*" : incoming;
  const port = target?.additional_ports?.find((port) => port.slot === rule.target_port);
  const portText = !rule.target_port ? `Primary · ${target?.port ?? "—"}` : port ? `${port.label || `Port ${port.slot}`} · ${port.port}` : `Port ${rule.target_port}`;
  const portNumber = !rule.target_port ? target?.port : port?.port;
  const tile = "flex size-9 shrink-0 items-center justify-center border font-mono text-xs";
  return <div className={cn("group border bg-background transition-colors hover:border-primary/40", editable && "border-primary/30")}>
    <div className="flex gap-3 p-3 @3xl:gap-4 @3xl:p-4">
      <span className={cn(tile, "border-primary/20 bg-primary/8 text-primary")} title={`Route ${index + 1}`} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      <div className="grid min-w-0 flex-1 gap-3">
        <div className="grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-3 @3xl:grid-cols-[minmax(0,1.1fr)_1.5rem_minmax(0,1fr)_minmax(0,0.85fr)] @3xl:gap-x-4">
          <div className="col-span-2 grid min-w-0 gap-1.5 @3xl:col-span-1">
            <Label htmlFor={editable ? `${id}-path` : undefined} className={kicker}>Path</Label>
            {editable ? <Input id={`${id}-path`} className="h-9 border-primary/25 bg-primary/3 font-mono text-primary" placeholder="/events" value={rule.path} onChange={(e) => onChange({ path: e.target.value })} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} /> : host ? <a href={`https://${host}${rule.exact ? path : `${path}/`}`} target="_blank" rel="noreferrer" className="inline-flex h-9 min-w-0 items-center gap-1.5 font-mono text-sm text-primary underline-offset-4 hover:underline"><span className="truncate">{path}</span><ExternalLink className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden="true" /></a> : <p className="flex h-9 min-w-0 items-center font-mono text-sm text-primary"><span className="truncate">{path}</span></p>}
          </div>
          <div className="hidden items-center justify-center pt-7 text-primary/50 @3xl:flex" aria-hidden="true"><ArrowRight className="size-4" /></div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={editable ? `${id}-target` : undefined} className={kicker}>Send to</Label>
            {editable ? <Select value={choices.some((service) => service.id === rule.target) ? rule.target : ""} onValueChange={(value) => onChange({ target: value, target_port: value === ownId ? targets.find((service) => service.id === ownId)?.additional_ports?.[0]?.slot ?? -1 : 0 })} disabled={disabled}><SelectTrigger id={`${id}-target`} className="h-9 w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{choices.map((service) => <SelectItem key={service.id} value={service.id}>{service.name}{service.id === ownId ? " · this service" : ""}</SelectItem>)}</SelectContent></Select> : <p className="flex h-9 min-w-0 items-center text-sm font-medium"><span className="truncate">{target?.name ?? "—"}</span></p>}
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={editable ? `${id}-port` : undefined} className={kicker}>Port</Label>
            {editable ? target ? <DestinationPortSelect id={`${id}-port`} target={target} slot={rule.target_port} own={rule.target === ownId} onChange={(target_port) => onChange({ target_port })} disabled={disabled} /> : <p className="py-2 text-xs text-muted-foreground">Choose a destination service.</p> : <p className="flex h-9 items-center"><span className="border bg-muted/10 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{portText}</span></p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {editable ? <>
            <div role="group" aria-label={`Match behavior for route ${index + 1}`} className="inline-flex border bg-background p-0.5">{[false, true].map((exact) => <button key={String(exact)} type="button" disabled={disabled} aria-pressed={rule.exact === exact} onClick={() => onChange({ exact })} className={cn("px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", rule.exact === exact ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>{exact ? "Exact" : "Prefix"}</button>)}</div>
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Checkbox checked={rule.strip_path} onCheckedChange={(value) => onChange({ strip_path: value === true })} disabled={disabled} /><Scissors className="size-3.5" aria-hidden="true" />Strip path</Label>
          </> : <>
            <span className="border border-primary/15 bg-primary/8 px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide text-primary uppercase">{rule.exact ? "Exact" : "Prefix"}</span>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">{rule.strip_path && <Scissors className="size-3.5" aria-hidden="true" />}{rule.strip_path ? "Strip path" : "Keep path"}</span>
          </>}
          {rule.path.trim() && <span className="ml-auto inline-flex max-w-full min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground" title={incoming}><span className="truncate">{incoming}</span><ArrowRight className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{target?.name ?? "—"}{portNumber ? <span className="text-muted-foreground/70">:{portNumber}</span> : null} {outgoing}</span></span>}
        </div>
      </div>
      {onRemove && <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground hover:text-destructive" aria-label={editable ? `Remove route ${index + 1}` : `Remove the route for ${rule.path}`} onClick={onRemove} disabled={disabled}><Trash2 className="size-4" /></Button>}
    </div>
    {actions && <div className="border-t px-3 py-3 @3xl:px-4">{actions}</div>}
  </div>;
}
