import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Globe, Loader2, Plus, Route, X } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type Namespace, type Service, type ServiceRoute } from "@/lib/pb";
import { fetchRouteServices } from "@/lib/route-services";
import { creationRoutesProblem, ownServiceTarget, routePath, type CreationRoute } from "@/lib/service-traffic";
import { RouteRuleCard } from "@/components/route-rule-card";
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
  const [draft, setDraft] = useState<CreationRoute | null>(null);
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const add = useMutation({
    mutationFn: (route: CreationRoute) => pb.send<ServiceRoute>(`/api/services/${service.id}/routes`, { method: "POST", body: route }),
    onSuccess: () => { setDraft(null); refresh(); toast.success("Route added."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => pb.send(`/api/services/${service.id}/routes/${id}`, { method: "DELETE" }), onSuccess: () => { refresh(); toast.success("Route removed."); }, onError: (error: Error) => toast.error(error.message) });
  const list = [...(routes.data ?? [])].sort((a, b) => b.path.length - a.path.length || Number(b.exact) - Number(a.exact) || a.path.localeCompare(b.path));
  const problem = draft ? creationRoutesProblem([{ ...draft, target: draft.target === service.id ? ownServiceTarget : draft.target }], service.additional_ports ?? []) || (list.some((route) => route.path.toLowerCase() === routePath(draft.path).toLowerCase() && route.exact === draft.exact) ? "This path already has a route with the same match type." : "") : "";
  const canAdd = canManage && !routes.isLoading && !routes.isError && choices.length > 0 && list.length < 20;
  const start = () => {
    const target = choices[0];
    if (target) setDraft({ path: "", target: target.id, target_port: target.id === service.id ? service.additional_ports?.[0]?.slot ?? -1 : 0, exact: false, strip_path: false });
  };
  return <Card className="h-full min-w-0">
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Routes<span className="text-xs font-normal text-muted-foreground">{list.length} / 20</span><DocsLink path="domains-and-networks/#route-a-path-to-another-service" topic="Routes" /></CardTitle>{canManage && !draft && <Button variant="outline" size="sm" disabled={!canAdd} onClick={start}><Plus />Add route</Button>}</div>
      <CardDescription>Give a path its own destination. Everything else stays on primary.</CardDescription>
    </CardHeader>
    <CardContent className="@container grid min-w-0 gap-3">
      <div className="flex gap-3 border bg-muted/5 p-3 @3xl:gap-4 @3xl:p-4">
        <span className="flex size-9 shrink-0 items-center justify-center border bg-muted/10 text-muted-foreground" aria-hidden="true"><Globe className="size-4" /></span>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Default route</span><span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground/70 uppercase">All unmatched paths</span></p>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            {host ? <a href={`https://${host}/`} target="_blank" rel="noreferrer" className="min-w-0 truncate font-mono text-sm text-primary underline-offset-4 hover:underline" title={host}>{host}<span className="text-primary/60">/*</span></a> : <p className="min-w-0 truncate font-mono text-sm text-primary">{service.name}<span className="text-primary/60">/*</span></p>}
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate text-sm font-medium">{service.name}</span>
            <span className="border bg-muted/10 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">Primary · {service.port}</span>
          </div>
          <p className="text-xs text-muted-foreground">Everything no path rule below matches.</p>
        </div>
      </div>
      {routes.isError ? <p role="alert" className="text-sm text-muted-foreground">Couldn't load routes.</p> : routes.isLoading ? <p role="status" className="text-xs text-muted-foreground">Loading path rules…</p> : <>
        {list.length === 0 && !draft && <div className="flex items-start gap-3 border border-dashed bg-muted/10 p-4"><Route className="mt-0.5 size-5 shrink-0 text-primary/60" /><div><p className="text-sm font-medium">One address, more destinations</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Send a path to an additional listener here, or to another public service.</p></div></div>}
        {list.map((route, index) => <RouteRuleCard key={route.id} rule={{ path: route.path, target: route.target, target_port: route.target_port ?? 0, exact: route.exact, strip_path: route.strip_path }} index={index} targets={targets} ownId={service.id} host={host} onRemove={canManage ? () => remove.mutate(route.id) : undefined} disabled={remove.isPending} />)}
        {draft && <form onSubmit={(event) => { event.preventDefault(); if (!problem && !add.isPending && list.length < 20) add.mutate(draft); }}>
          <RouteRuleCard rule={draft} index={list.length} targets={targets} ownId={service.id} onChange={(patch) => setDraft({ ...draft, ...patch })} disabled={add.isPending} actions={<div className="flex w-full flex-wrap items-center justify-end gap-2">{problem && <p className="mr-auto text-xs text-muted-foreground">{problem}</p>}<Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={add.isPending}><X />Cancel</Button><Button type="submit" size="sm" disabled={!!problem || add.isPending || list.length >= 20}>{add.isPending && <Loader2 className="animate-spin" />}Add route</Button></div>} />
        </form>}
      </>}
      {!canManage && <p className="text-xs text-muted-foreground">Only approved namespace administrators can change routes.</p>}
      {canManage && !services.isLoading && choices.length === 0 && <p className="text-xs text-muted-foreground">Add an additional port here or create another public web service to add a path route.</p>}
    </CardContent>
  </Card>;
}
