import { useQuery } from "@tanstack/react-query";
import { Plus, Route } from "lucide-react";
import type { AdditionalPort } from "@/lib/pb";
import { fetchRouteServices } from "@/lib/route-services";
import { ownServiceTarget, type CreationRoute } from "@/lib/service-traffic";
import { RouteRuleCard } from "@/components/route-rule-card";
import { Button } from "@/components/ui/button";

export function CreationRoutesEditor({ namespaceId, name, primary, ports, routes, onChange, disabled }: { namespaceId?: string; name: string; primary: number; ports: AdditionalPort[]; routes: CreationRoute[]; onChange: (routes: CreationRoute[]) => void; disabled?: boolean }) {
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
      <div><h3 className="flex items-center gap-2 text-sm font-medium"><Route className="size-4 text-primary" />Path routes <span className="text-xs font-normal text-muted-foreground">{routes.length} / 20</span></h3><p className="mt-1 text-xs text-muted-foreground">Give a path its own destination. Everything else stays on primary.</p></div>
      <Button type="button" variant="outline" size="sm" onClick={add} disabled={disabled || routes.length >= 20 || targets.length === 0}><Plus />Add route</Button>
    </div>
    {services.isError && <p role="alert" className="text-xs text-destructive">Other services couldn’t be loaded. You can still route to an additional port here.</p>}
    {routes.length === 0 && <div className="flex items-start gap-3 border border-dashed bg-background/60 p-4"><Route className="mt-0.5 size-5 shrink-0 text-primary/60" /><div><p className="text-sm font-medium">One address, more destinations</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Send <span className="font-mono">/events</span> to a streaming listener, or <span className="font-mono">/api</span> to another service.{targets.length === 0 && " Add a listener above to get started."}</p></div></div>}
    {routes.length > 0 && <div className="divide-y border">
      {routes.map((route, index) => <RouteRuleCard key={index} rule={route} index={index} targets={targets} ownId={ownServiceTarget} first={index === 0} last={index === routes.length - 1} onChange={(patch) => update(index, patch)} onRemove={() => onChange(routes.filter((_, at) => at !== index))} disabled={disabled} />)}
    </div>}
  </div>;
}
