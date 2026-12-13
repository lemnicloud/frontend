import { useId, useState, type FormEvent } from "react";
import { ArrowRight, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
import type { Service } from "@/lib/pb";
import { routePath, type CreationRoute } from "@/lib/service-traffic";
import { cn } from "@/lib/utils";
import { DestinationPortSelect } from "@/components/route-destination-port";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export type RouteTarget = Pick<Service, "id" | "name" | "port" | "additional_ports">;

function portText(target: RouteTarget | undefined, slot: number) {
  if (!slot) return `Primary · ${target?.port ?? "—"}`;
  const port = target?.additional_ports?.find((port) => port.slot === slot);
  return port ? `${port.label || `Port ${port.slot}`} · ${port.port}` : `Port ${slot}`;
}

/** Saved routes in match order, with the service's own primary port catching everything else. */
export function RoutesTable({ routes, targets, ownId, host, onRemove, disabled }: { routes: (CreationRoute & { key: string })[]; targets: RouteTarget[]; ownId: string; host?: string; onRemove?: (key: string) => void; disabled?: boolean }) {
  const own = targets.find((target) => target.id === ownId);
  return <div className="min-w-0 overflow-x-auto border">
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="px-3 py-2 font-normal">Path</th><th className="w-6 p-0" /><th className="px-3 py-2 font-normal">Destination</th><th className="w-12" /></tr></thead>
      <tbody>
        {routes.map((route) => {
          const target = targets.find((service) => service.id === route.target);
          const path = routePath(route.path);
          return <tr key={route.key} className="border-b">
            <td className="w-2/5 px-3 py-2.5"><span className="flex min-w-0 flex-wrap items-center gap-2">{host ? <a href={`https://${host}${route.exact ? path : `${path}/`}`} target="_blank" rel="noreferrer" className="break-all font-mono underline-offset-4 hover:underline">{path}</a> : <span className="break-all font-mono">{path}</span>}<span className="border px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground">{route.exact ? "Exact" : "Prefix"}</span></span></td>
            <td className="w-6 p-0 text-muted-foreground/60"><ArrowRight className="size-3.5" aria-label="to" /></td>
            <td className="px-3 py-2.5"><p className="truncate">{target?.name ?? "—"}{route.target === ownId && <span className="text-muted-foreground"> (this service)</span>}</p><p className="mt-0.5 text-xs text-muted-foreground">{portText(target, route.target_port)}{route.strip_path && (route.exact ? " · Remove path" : " · Trim prefix")}</p></td>
            <td className="w-12 px-2 text-right">{onRemove && <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={disabled} aria-label={`Actions for ${path}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end"><DropdownMenuItem variant="destructive" onSelect={() => onRemove(route.key)}><Trash2 /> Remove</DropdownMenuItem></DropdownMenuContent>
            </DropdownMenu>}</td>
          </tr>;
        })}
        <tr className="bg-muted/40">
          <td className="px-3 py-2.5 font-mono">/</td>
          <td className="w-6 p-0 text-muted-foreground/60"><ArrowRight className="size-3.5" aria-label="to" /></td>
          <td className="px-3 py-2.5"><p className="truncate">{own?.name ?? "This service"} <span className="text-muted-foreground">(this service)</span></p><p className="mt-0.5 text-xs text-muted-foreground">Primary · {own?.port || "—"}</p></td>
          <td />
        </tr>
      </tbody>
    </table>
  </div>;
}

/** Adds one route; problem(rule) returns why it can't be saved yet. */
export function AddRouteDialog({ open, onOpenChange, initial, targets, ownId, host, problem, pending, onSubmit }: { open: boolean; onOpenChange: (open: boolean) => void; initial: CreationRoute; targets: RouteTarget[]; ownId: string; host?: string; problem: (rule: CreationRoute) => string; pending?: boolean; onSubmit: (rule: CreationRoute) => void }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      {open && <RouteForm initial={initial} targets={targets} ownId={ownId} host={host} problem={problem} pending={pending} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />}
    </DialogContent>
  </Dialog>;
}

function RouteForm({ initial, targets, ownId, host, problem, pending, onCancel, onSubmit }: { initial: CreationRoute; targets: RouteTarget[]; ownId: string; host?: string; problem: (rule: CreationRoute) => string; pending?: boolean; onCancel: () => void; onSubmit: (rule: CreationRoute) => void }) {
  const id = useId();
  const [rule, setRule] = useState(initial);
  const change = (patch: Partial<CreationRoute>) => setRule({ ...rule, ...patch });
  const target = targets.find((service) => service.id === rule.target);
  const choices = targets.filter((service) => service.id !== ownId || (service.additional_ports ?? []).length > 0);
  const issue = problem(rule);
  const path = routePath(rule.path);
  const incoming = rule.exact ? path : `${path}/*`;
  const outgoing = rule.strip_path ? rule.exact ? "/" : "/*" : incoming;
  const submit = (event: FormEvent) => { event.preventDefault(); if (!issue && !pending) onSubmit(rule); };
  return <form onSubmit={submit} className="grid min-w-0 gap-5">
    <DialogHeader><DialogTitle>Add route</DialogTitle><DialogDescription>Requests to this path go to the service you choose.</DialogDescription></DialogHeader>
    <div className="grid gap-2">
      <Label htmlFor={`${id}-path`}>Path</Label>
      <Input id={`${id}-path`} className="font-mono" placeholder="/api" value={rule.path} onChange={(event) => change({ path: event.target.value })} disabled={pending} autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <div role="group" aria-label="Match" className="inline-flex w-fit border p-0.5">{[false, true].map((exact) => <button key={String(exact)} type="button" disabled={pending} aria-pressed={rule.exact === exact} onClick={() => change({ exact })} className={cn("px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", rule.exact === exact ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>{exact ? "Exact" : "Prefix"}</button>)}</div>
    </div>
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <div className="grid min-w-0 gap-2"><Label htmlFor={`${id}-target`}>Service</Label><Select value={choices.some((service) => service.id === rule.target) ? rule.target : ""} onValueChange={(value) => change({ target: value, target_port: value === ownId ? targets.find((service) => service.id === ownId)?.additional_ports?.[0]?.slot ?? -1 : 0 })} disabled={pending}><SelectTrigger id={`${id}-target`} className="w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{choices.map((service) => <SelectItem key={service.id} value={service.id}>{service.name}{service.id === ownId ? " · this service" : ""}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid min-w-0 gap-2"><Label htmlFor={`${id}-port`}>Port</Label>{target ? <DestinationPortSelect id={`${id}-port`} target={target} slot={rule.target_port} own={rule.target === ownId} onChange={(target_port) => change({ target_port })} disabled={pending} /> : <p className="py-2 text-xs text-muted-foreground">Choose a service first.</p>}</div>
    </div>
    <Label className="flex w-fit items-center gap-2 font-normal"><Switch checked={rule.strip_path} onCheckedChange={(strip_path) => change({ strip_path })} disabled={pending} />{rule.exact ? "Remove path" : "Trim prefix"}</Label>
    {rule.path.trim() && <div className="grid min-w-0 gap-1 border border-dashed px-3 py-2.5 font-mono text-xs text-muted-foreground">
      <p className="truncate">{host ?? "your address"}<span className="text-foreground">{incoming}</span></p>
      <p className="truncate">→ {target?.name ?? "—"}:{(rule.target_port ? target?.additional_ports?.find((port) => port.slot === rule.target_port)?.port : target?.port) ?? "—"}<span className="text-foreground">{outgoing}</span></p>
    </div>}
    <DialogFooter className="items-center">
      {issue && rule.path.trim() && <p role="alert" className="mr-auto text-xs text-muted-foreground">{issue}</p>}
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>Cancel</Button>
      <Button type="submit" disabled={!!issue || pending}>{pending && <Loader2 className="animate-spin" />}Add route</Button>
    </DialogFooter>
  </form>;
}
