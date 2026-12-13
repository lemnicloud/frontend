import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Route } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type Namespace, type Service, type ServiceRoute } from "@/lib/pb";
import { fetchRouteServices } from "@/lib/route-services";
import { creationRoutesProblem, ownServiceTarget, routePath, type CreationRoute } from "@/lib/service-traffic";
import { AddRouteDialog, RoutesTable } from "@/components/route-table";
import { DocsLink } from "@/components/docs-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function RoutesCard({ service, namespace, host }: { service: Service; namespace?: Namespace; host?: string }) {
  const me = currentUser();
  const canManage = !!me?.approved && (!!me.superadmin || !!namespace?.admins?.includes(me.id));
  const cache = useQueryClient();
  const key = ["service-routes", service.id];
  const routes = useQuery({ queryKey: key, queryFn: () => pb.collection("service_routes").getFullList<ServiceRoute>({ filter: pb.filter("service = {:id}", { id: service.id }), sort: "path" }) });
  const services = useQuery({ queryKey: ["services", service.namespace, "route-targets"], queryFn: () => fetchRouteServices(service.namespace) });
  const targets = [service, ...(services.data ?? []).filter((target) => target.id !== service.id)];
  const choices = targets.filter((target) => target.id !== service.id || (service.additional_ports ?? []).length > 0);
  const [adding, setAdding] = useState(false);
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const add = useMutation({
    mutationFn: (route: CreationRoute) => pb.send<ServiceRoute>(`/api/services/${service.id}/routes`, { method: "POST", body: { ...route, path: routePath(route.path) } }),
    onSuccess: () => { setAdding(false); refresh(); toast.success("Route added."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => pb.send(`/api/services/${service.id}/routes/${id}`, { method: "DELETE" }), onSuccess: () => { refresh(); toast.success("Route removed."); }, onError: (error: Error) => toast.error(error.message) });
  const list = [...(routes.data ?? [])].sort((a, b) => b.path.length - a.path.length || Number(b.exact) - Number(a.exact) || a.path.localeCompare(b.path));
  const problem = (draft: CreationRoute) => creationRoutesProblem([{ ...draft, target: draft.target === service.id ? ownServiceTarget : draft.target }], service.additional_ports ?? []) || (list.some((route) => route.path.toLowerCase() === routePath(draft.path).toLowerCase() && route.exact === draft.exact) ? "This path already has a route with the same match type." : "") || (list.length >= 20 ? "A service can have up to 20 routes." : "");
  const canAdd = canManage && !routes.isLoading && !routes.isError && choices.length > 0 && list.length < 20;
  const first = choices[0];
  const initial: CreationRoute = { path: "", target: first?.id ?? "", target_port: first?.id === service.id ? service.additional_ports?.[0]?.slot ?? -1 : 0, exact: false, strip_path: false };
  return <Card className="h-full min-w-0">
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Routes<span className="border px-1.5 py-0.5 text-xs font-normal text-muted-foreground">{list.length} / 20</span><DocsLink path="domains-and-networks/#route-a-path-to-another-service" topic="Routes" /></CardTitle>{canManage && <Button variant="outline" size="sm" disabled={!canAdd} onClick={() => setAdding(true)}><Plus />Add route</Button>}</div>
      <CardDescription>Send specific paths to another service or port. Everything else goes to this service.</CardDescription>
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4">
      {routes.isError ? <p role="alert" className="text-sm text-muted-foreground">Couldn't load routes.</p> : routes.isLoading ? <p role="status" className="text-xs text-muted-foreground">Loading routes…</p>
        : <RoutesTable routes={list.map((route) => ({ key: route.id, path: route.path, target: route.target, target_port: route.target_port ?? 0, exact: route.exact, strip_path: route.strip_path }))} targets={targets} ownId={service.id} host={host} onRemove={canManage ? (id) => remove.mutate(id) : undefined} disabled={remove.isPending} />}
      {!canManage && <p className="text-xs text-muted-foreground">Only approved namespace administrators can change routes.</p>}
      {canManage && !services.isLoading && choices.length === 0 && <p className="text-xs text-muted-foreground">Add an additional port here or create another public web service to add a path route.</p>}
      <AddRouteDialog open={adding} onOpenChange={setAdding} initial={initial} targets={targets} ownId={service.id} host={host} problem={problem} pending={add.isPending} onSubmit={(route) => add.mutate(route)} />
    </CardContent>
  </Card>;
}
