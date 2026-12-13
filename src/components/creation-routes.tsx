import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Route } from "lucide-react";
import type { AdditionalPort } from "@/lib/pb";
import { fetchRouteServices } from "@/lib/route-services";
import { creationRoutesProblem, ownServiceTarget, type CreationRoute } from "@/lib/service-traffic";
import { AddRouteDialog, RoutesTable } from "@/components/route-table";
import { Button } from "@/components/ui/button";

export function CreationRoutesEditor({ namespaceId, name, primary, ports, routes, onChange, disabled }: { namespaceId?: string; name: string; primary: number; ports: AdditionalPort[]; routes: CreationRoute[]; onChange: (routes: CreationRoute[]) => void; disabled?: boolean }) {
  const services = useQuery({ queryKey: ["services", namespaceId, "route-targets"], enabled: !!namespaceId, queryFn: () => fetchRouteServices(namespaceId!) });
  const [adding, setAdding] = useState(false);
  const own = { id: ownServiceTarget, name: name || "This service", port: primary, additional_ports: ports };
  const targets = [own, ...(services.data ?? [])];
  const choices = [...(ports.length ? [own] : []), ...(services.data ?? [])];
  const first = choices[0];
  const initial: CreationRoute = { path: "", target: first?.id ?? "", target_port: first?.id === ownServiceTarget ? ports[0].slot : 0, exact: false, strip_path: false };
  return <div className="grid gap-4 border-t pt-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="flex items-center gap-2 text-sm font-medium"><Route className="size-4 text-primary" />Routes <span className="border px-1.5 py-0.5 text-xs font-normal text-muted-foreground">{routes.length} / 20</span></h3><p className="mt-1 text-xs text-muted-foreground">Send specific paths to another service or port. Everything else goes to this service.</p></div>
      <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)} disabled={disabled || routes.length >= 20 || choices.length === 0}><Plus />Add route</Button>
    </div>
    {services.isError && <p role="alert" className="text-xs text-destructive">Other services couldn’t be loaded. You can still route to an additional port here.</p>}
    <RoutesTable routes={routes.map((route, index) => ({ ...route, key: String(index) }))} targets={targets} ownId={ownServiceTarget} onRemove={(key) => onChange(routes.filter((_, at) => String(at) !== key))} disabled={disabled} />
    {choices.length === 0 && <p className="text-xs text-muted-foreground">Add an additional port above, or create another public web service, to add a route.</p>}
    <AddRouteDialog open={adding} onOpenChange={setAdding} initial={initial} targets={targets} ownId={ownServiceTarget} problem={(route) => creationRoutesProblem([...routes, route], ports)} onSubmit={(route) => { onChange([...routes, route]); setAdding(false); }} />
  </div>;
}
