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

// One column template for the trunk, every rule and the composer, so paths, arrows and
// destinations line up down the page like a routing table.
const columns = "@3xl:grid-cols-[minmax(0,24rem)_1.5rem_minmax(0,1fr)_auto]";

/**
 * The switchboard spine: a hairline down the left with a node per route. The default route
 * is the trunk; path rules hang off it.
 */
export function RouteRail({ first, last, active }: { first?: boolean; last?: boolean; active?: boolean }) {
  return <div className="relative w-[22px] shrink-0 self-stretch" aria-hidden="true">
    {!first && <span className="absolute top-0 left-1/2 h-6 w-px -translate-x-1/2 bg-muted-foreground/30" />}
    {!last && <span className="absolute top-6 bottom-0 left-1/2 w-px -translate-x-1/2 bg-muted-foreground/30" />}
    <span className={cn("absolute top-6 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2", active ? "bg-primary" : "bg-muted-foreground/45")} />
  </div>;
}

/** The trunk: everything unmatched arrives here. */
export function DefaultRouteRow({ host, name, port, trailing, note, first = true, last = false }: { host?: string; name: string; port: number; trailing?: ReactNode; note?: ReactNode; first?: boolean; last?: boolean }) {
  return <div className="flex gap-3.5">
    <RouteRail first={first} last={last} active />
    <div className={cn("grid min-w-0 flex-1 items-center gap-x-3 gap-y-1.5 py-5 pr-4", columns)}>
      <div className="min-w-0 @3xl:col-span-2">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-mono text-[10px] tracking-[0.13em] text-muted-foreground uppercase">Default route</span>
          <span className="text-[11px] text-muted-foreground/70">all unmatched paths</span>
        </p>
        <p className="mt-1.5 min-w-0 font-mono text-sm break-all" title={host ? `https://${host}/` : name}>
          {host
            ? <a href={`https://${host}/`} target="_blank" rel="noreferrer" className="text-foreground underline-offset-4 hover:underline">{host}</a>
            : <span className="text-foreground">{name}</span>}
          <span className="text-muted-foreground/70">/*</span>
        </p>
        {note && <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-muted-foreground">{note}</p>}
      </div>
      <div className="min-w-0">
        {trailing ?? <p className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-sm font-medium">{name}</span>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">:{port}</span>
        </p>}
      </div>
      <div className="hidden @3xl:block" aria-hidden="true" />
    </div>
  </div>;
}

/**
 * One path rule. Read-only rows are a single aligned line: path with its match mode,
 * destination and port, and the strip marker. The composer reuses the same columns with
 * labels shown once.
 */
export function RouteRuleCard({ rule, index, targets, ownId, onChange, onRemove, disabled, host, first, last, actions }: { rule: CreationRoute; index: number; targets: RouteTarget[]; ownId: string; onChange?: (patch: Partial<CreationRoute>) => void; onRemove?: () => void; disabled?: boolean; host?: string; first?: boolean; last?: boolean; actions?: ReactNode }) {
  const id = useId();
  const editable = !!onChange;
  const target = targets.find((service) => service.id === rule.target);
  const choices = targets.filter((service) => service.id !== ownId || (service.additional_ports ?? []).length > 0);
  const path = routePath(rule.path);
  const incoming = rule.exact ? path : `${path}/*`;
  const outgoing = rule.strip_path ? rule.exact ? "/" : "/*" : incoming;
  const port = target?.additional_ports?.find((port) => port.slot === rule.target_port);
  const portNumber = !rule.target_port ? target?.port : port?.port;
  const modeTag = <span className="shrink-0 font-mono text-[9px] leading-none tracking-[0.14em] text-muted-foreground/75 uppercase">{rule.exact ? "exact" : "prefix"}</span>;

  if (!editable) {
    return <div className="group flex gap-3.5 transition-colors hover:bg-muted/30">
      <RouteRail first={first} last={last} />
      <div className={cn("grid min-w-0 flex-1 items-center gap-x-3 gap-y-1 py-3.5 pr-3", columns)}>
        <div className="flex min-w-0 items-baseline gap-2">
          {host
            ? <a href={`https://${host}${rule.exact ? path : `${path}/`}`} target="_blank" rel="noreferrer" className="min-w-0 truncate font-mono text-sm text-foreground underline-offset-4 hover:underline">{incoming}</a>
            : <span className="min-w-0 truncate font-mono text-sm text-foreground">{incoming}</span>}
          {modeTag}
        </div>
        <ArrowRight className="hidden size-4 text-muted-foreground/40 @3xl:block" aria-hidden="true" />
        <p className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-sm font-medium">{target?.name ?? "—"}</span>
          {portNumber ? <span className="shrink-0 font-mono text-xs text-muted-foreground">:{portNumber}</span> : null}
        </p>
        <div className="flex min-h-5 items-center justify-self-end gap-2">
          {rule.strip_path && <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><Scissors className="size-3" aria-hidden="true" />strip</span>}
          {onRemove && <Button type="button" variant="ghost" size="icon" className="size-6 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100" aria-label={`Remove the route for ${rule.path}`} onClick={onRemove} disabled={disabled}><Trash2 className="size-3.5" /></Button>}
        </div>
      </div>
    </div>;
  }

  return <div className="flex gap-3.5 bg-primary/3">
    <RouteRail first={first} last={last} active />
    <form className="grid min-w-0 flex-1 gap-3 py-3.5 pr-3.5" onSubmit={(event) => event.preventDefault()}>
      <div className={cn("grid min-w-0 gap-3", columns)}>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-path`} className="text-[11px] text-muted-foreground">Path</Label>
          <Input id={`${id}-path`} className="h-9 border-primary/30 bg-background font-mono text-foreground" placeholder="/events" value={rule.path} onChange={(e) => onChange({ path: e.target.value })} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </div>
        <div className="hidden items-center justify-center pt-5 text-muted-foreground/40 @3xl:flex" aria-hidden="true"><ArrowRight className="size-4" /></div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor={`${id}-target`} className="text-[11px] text-muted-foreground">Service</Label>
          <Select value={choices.some((service) => service.id === rule.target) ? rule.target : ""} onValueChange={(value) => onChange({ target: value, target_port: value === ownId ? targets.find((service) => service.id === ownId)?.additional_ports?.[0]?.slot ?? -1 : 0 })} disabled={disabled}>
            <SelectTrigger id={`${id}-target`} className="h-9 w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger>
            <SelectContent>{choices.map((service) => <SelectItem key={service.id} value={service.id}>{service.name}{service.id === ownId ? " · this service" : ""}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-1.5 @3xl:w-36">
          <Label htmlFor={`${id}-port`} className="text-[11px] text-muted-foreground">Port</Label>
          {target ? <DestinationPortSelect id={`${id}-port`} target={target} slot={rule.target_port} own={rule.target === ownId} onChange={(target_port) => onChange({ target_port })} disabled={disabled} /> : <p className="py-2 text-xs text-muted-foreground">Choose a service first.</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label={`Match behavior for route ${index + 1}`} className="inline-flex border bg-background p-0.5">{[false, true].map((exact) => <button key={String(exact)} type="button" disabled={disabled} aria-pressed={rule.exact === exact} onClick={() => onChange({ exact })} className={cn("px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", rule.exact === exact ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>{exact ? "Exact" : "Prefix"}</button>)}</div>
        <Label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Checkbox checked={rule.strip_path} onCheckedChange={(value) => onChange({ strip_path: value === true })} disabled={disabled} /><Scissors className="size-3" aria-hidden="true" />Strip path</Label>
        {rule.path.trim() && <span className="ml-auto inline-flex max-w-full min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground" title={incoming}><span className="truncate">{incoming}</span><ArrowRight className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{outgoing}</span></span>}
      </div>
      {actions}
    </form>
  </div>;
}
