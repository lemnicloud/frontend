import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, Plus, Route, Trash2 } from "lucide-react";
import type { AdditionalPort } from "@/lib/pb";
import { fetchRouteServices } from "@/lib/route-services";
import { ownServiceTarget, routePath, type CreationRoute } from "@/lib/service-traffic";
import { cn } from "@/lib/utils";
import { DestinationPortSelect } from "@/components/route-destination-port";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function CreationRoutesEditor({ namespaceId, name, primary, ports, routes, onChange, disabled }: { namespaceId?: string; name: string; primary: number; ports: AdditionalPort[]; routes: CreationRoute[]; onChange: (routes: CreationRoute[]) => void; disabled?: boolean }) {
  const id = useId();
  const services = useQuery({ queryKey: ["services", namespaceId, "route-targets"], enabled: !!namespaceId, queryFn: () => fetchRouteServices(namespaceId!) });
  const own = { id: ownServiceTarget, name: name || "This service", port: primary, additional_ports: ports };
  const targets = [...(ports.length ? [own] : []), ...(services.data ?? [])];
  const update = (index: number, patch: Partial<CreationRoute>) => onChange(routes.map((route, at) => at === index ? { ...route, ...patch } : route));
  const add = () => {
    const target = targets[0];
    if (target) onChange([...routes, { path: "", target: target.id, target_port: target.id === ownServiceTarget ? ports[0].slot : 0, exact: false, strip_path: false }]);
  };
  return <div className="@container grid gap-4 border-t pt-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="flex items-center gap-2 text-sm font-medium"><Route className="size-4 text-primary" />Path routes <span className="font-mono text-[10px] font-normal text-muted-foreground">{routes.length} / 20</span></h3><p className="mt-1 text-xs text-muted-foreground">Give a path its own destination. Everything else stays on primary.</p></div>
      <Button type="button" variant="outline" size="sm" onClick={add} disabled={disabled || routes.length >= 20 || targets.length === 0}><Plus />Add route</Button>
    </div>
    {services.isError && <p role="alert" className="text-xs text-destructive">Other services couldn’t be loaded. You can still route to an additional port here.</p>}
    {routes.length === 0 && <div className="flex items-start gap-3 border border-dashed bg-background/60 p-4"><Route className="mt-0.5 size-5 shrink-0 text-primary/60" /><div><p className="text-sm font-medium">One address, more destinations</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Send <code>/events</code> to a streaming listener, or <code>/api</code> to another service.{targets.length === 0 && " Add a listener above to get started."}</p></div></div>}
    {routes.map((route, index) => {
      const target = route.target === ownServiceTarget ? own : targets.find((s) => s.id === route.target);
      const path = routePath(route.path);
      const incoming = route.exact ? path : `${path}/…`;
      const outgoing = route.strip_path ? route.exact ? "/" : "/…" : incoming;
      return <div key={index} className="overflow-hidden border bg-background shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b bg-muted/20 px-3 py-2"><div className="flex items-center gap-2"><span className="font-mono text-[10px] text-primary">{String(index + 1).padStart(2, "0")}</span><span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Path rule</span></div><Button type="button" variant="ghost" size="icon" className="size-6 text-muted-foreground hover:text-destructive" aria-label={`Remove route ${index + 1}`} onClick={() => onChange(routes.filter((_, at) => at !== index))} disabled={disabled}><Trash2 className="size-3.5" /></Button></div>
        <div className="grid items-start gap-3 p-3 @3xl:grid-cols-[minmax(0,0.8fr)_1.5rem_minmax(0,1.5fr)] @3xl:gap-4 @3xl:p-4">
          <div className="grid min-w-0 gap-2"><Label htmlFor={`${id}-path-${index}`} className="text-[10px] uppercase tracking-wider text-muted-foreground">When the path matches</Label><Input id={`${id}-path-${index}`} className="border-primary/25 bg-primary/3 font-mono text-primary" placeholder="/events" value={route.path} onChange={(e) => update(index, { path: e.target.value })} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></div>
          <div className="flex items-center justify-center text-primary/50 @3xl:pt-7" aria-hidden="true"><ArrowDown className="size-4 @3xl:hidden" /><ArrowRight className="hidden size-4 @3xl:block" /></div>
          <div className="grid min-w-0 items-start gap-3 @xl:grid-cols-2">
            <div className="grid min-w-0 gap-2"><Label htmlFor={`${id}-target-${index}`} className="text-[10px] uppercase tracking-wider text-muted-foreground">Send to service</Label><Select value={targets.some((s) => s.id === route.target) ? route.target : ""} onValueChange={(value) => update(index, { target: value, target_port: value === ownServiceTarget ? ports[0]?.slot ?? -1 : 0 })} disabled={disabled}><SelectTrigger id={`${id}-target-${index}`} className="w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{targets.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}{s.id === ownServiceTarget ? " · this service" : ""}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid min-w-0 gap-2"><Label htmlFor={`${id}-port-${index}`} className="text-[10px] uppercase tracking-wider text-muted-foreground">On port</Label>{target ? <DestinationPortSelect id={`${id}-port-${index}`} target={target} slot={route.target_port} own={route.target === ownServiceTarget} onChange={(target_port) => update(index, { target_port })} disabled={disabled} /> : <p className="py-2 text-xs text-muted-foreground">Choose a destination service.</p>}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t bg-muted/10 px-3 py-2.5 @3xl:px-4">
          <div role="group" aria-label={`Match behavior for route ${index + 1}`} className="inline-flex border bg-background p-0.5">{[false, true].map((exact) => <button key={String(exact)} type="button" disabled={disabled} aria-pressed={route.exact === exact} onClick={() => update(index, { exact })} className={cn("px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", route.exact === exact ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>{exact ? "Exact" : "Prefix"}</button>)}</div>
          <Label className="flex items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={route.strip_path} onCheckedChange={(value) => update(index, { strip_path: value === true })} disabled={disabled} />Strip path</Label>
          {route.path.trim() && <span className="ml-auto inline-flex max-w-full items-center gap-1.5 overflow-hidden font-mono text-[10px] text-muted-foreground"><span className="truncate">{incoming}</span><ArrowRight className="size-3 shrink-0" /><span className="truncate">{outgoing}</span></span>}
        </div>
      </div>;
    })}
  </div>;
}
