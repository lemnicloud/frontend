import { DestinationPortSelect } from "@/components/route-destination-port";
import { fetchRouteServices } from "@/lib/route-services";
import { portLabel } from "@/components/service-ports";
import { DocsLink } from "@/components/docs-link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, Globe, Loader2, Plus, Route, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type Namespace, type Service, type ServiceRoute } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** One branch off the map's line. The last has no line below its joint. */
function Branch({ last, active, children }: { last?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <li className="relative pl-7">
      {/* The joint meets the middle of the row, which is the whole item less its bottom padding. */}
      <span className={cn("absolute left-2.5 top-0 w-px bg-primary/30", last ? "h-[calc(50%-0.25rem)]" : "h-full")} aria-hidden="true" />
      <span className={cn("absolute left-2.5 top-[calc(50%-0.25rem)] h-px w-4.5", active ? "bg-primary" : "bg-primary/30")} aria-hidden="true" />
      <div className="min-w-0 pb-2">{children}</div>
    </li>
  );
}

/** A path, opening on the service's address when it has one. */
function PathLink({ host, path, exact }: { host?: string; path: string; exact?: boolean }) {
  const style = "font-mono font-medium text-primary";
  if (!host) return <span className={style}>{path}</span>;
  // With its slash, so the link doesn't go through the path's redirect. An exact path has none.
  const href = `https://${host}${path === "/" || exact ? path : `${path}/`}`;
  return <a href={href} target="_blank" rel="noreferrer" className={cn(style, "underline-offset-4 hover:underline")}>{path}</a>;
}

/** Two options side by side, the chosen one filled. */
function Toggle({ label, value, options, onChange }: { label: string; value: boolean; options: [string, string]; onChange: (value: boolean) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-grid grid-cols-2 border bg-background text-xs max-sm:w-full">
      {options.map((text, i) => {
        const option = i === 1;
        return (
          <button key={text} type="button" role="radio" aria-checked={value === option} onClick={() => onChange(option)} className={cn("h-8 px-3 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset", value === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{text}</button>
        );
      })}
    </div>
  );
}

/** Paths on this service's addresses that go to its own ports or another web service, drawn as
    a map: the address at the top, a branch per path, longest first as they're matched, and
    / for everything else, which stays with this service. */
export function RoutesCard({ service, namespace, host }: { service: Service; namespace?: Namespace; host?: string }) {
  const me = currentUser();
  const canManage = !!me?.approved && (!!me.superadmin || !!namespace?.admins?.includes(me.id));
  const cache = useQueryClient();
  const key = ["service-routes", service.id];
  const routes = useQuery({
    queryKey: key,
    queryFn: () => pb.collection("service_routes").getFullList<ServiceRoute>({ filter: pb.filter("service = {:id}", { id: service.id }), sort: "path" }),
  });
  const services = useQuery({
    queryKey: ["services", service.namespace, "route-targets"],
    queryFn: () => fetchRouteServices(service.namespace),
  });
  const targets = [...((service.additional_ports ?? []).length ? [service] : []), ...(services.data ?? []).filter((s) => s.id !== service.id)];
  const serviceById = (id: string) => id === service.id ? service : services.data?.find((s) => s.id === id);
  const nameOf = (id: string) => serviceById(id)?.name ?? "…";
  const [adding, setAdding] = useState(false);
  const [path, setPath] = useState("");
  const [target, setTarget] = useState("");
  const [targetPort, setTargetPort] = useState("0");
  const destination = targets.find((s) => s.id === target);
  const [strip, setStrip] = useState(false);
  const [exact, setExact] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  // The path as it will be saved, for the form's hint.
  const trimmed = path.trim().replace(/^\/+|\/+$/g, "");
  const shown = `/${trimmed || "api"}`;
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const close = () => { setAdding(false); setPath(""); setTarget(""); setTargetPort("0"); setStrip(false); setExact(false); setShowOptions(false); };
  const add = useMutation({
    mutationFn: () => pb.send<ServiceRoute>(`/api/services/${service.id}/routes`, { method: "POST", body: { path, target, target_port: Number(targetPort), strip_path: strip, exact } }),
    onSuccess: () => { close(); refresh(); toast.success("Route added."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => pb.send(`/api/services/${service.id}/routes/${id}`, { method: "DELETE" }),
    onSuccess: () => { refresh(); toast.success("Route removed."); },
    onError: (error: Error) => toast.error(error.message),
  });
  // Longest first, the order they're matched in, and an exact path before the rest of it.
  const list = [...(routes.data ?? [])].sort((a, b) => b.path.length - a.path.length || Number(b.exact) - Number(a.exact) || a.path.localeCompare(b.path));
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Routes<DocsLink path="domains-and-networks/#route-a-path-to-another-service" topic="Routes" /></CardTitle>
        <CardDescription>Route paths to additional ports here, or another web service’s primary port.</CardDescription>
      </CardHeader>
      <CardContent>
        {routes.isError ? <p className="text-sm text-muted-foreground">Couldn't load routes.</p> : (
          <>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="flex size-5.5 shrink-0 items-center justify-center bg-primary/10 text-primary" aria-hidden="true"><Globe className="size-3.5" /></span>
              <span className="truncate font-mono text-xs">{host || service.name}</span>
            </div>
            <ul className="mt-0">
              {list.map((route) => (
                <Branch key={route.id}>
                  <div className="group flex min-w-0 items-center gap-3 border bg-card px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <PathLink host={host} path={route.path} exact={route.exact} />
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 truncate font-medium">{nameOf(route.target)}</span>
                        <span className="text-xs text-muted-foreground">{serviceById(route.target) ? portLabel(serviceById(route.target)!, route.target_port ?? 0) : "Primary"}</span>
                        {(route.exact || route.strip_path) && <span className="shrink-0 text-xs text-muted-foreground">{[route.exact && "Exact", route.strip_path && "Strip path"].filter(Boolean).join(" · ")}</span>}
                      </div>
                    </div>
                    {canManage && <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" disabled={remove.isPending} onClick={() => remove.mutate(route.id)} aria-label={`Remove the route for ${route.path}`}><Trash2 /></Button>}
                  </div>
                </Branch>
              ))}
              {adding && (
                <Branch active>
                  <form className="grid grid-cols-[minmax(0,1fr)] gap-3 border border-dashed border-primary/50 bg-primary/5 p-3" onSubmit={(event) => { event.preventDefault(); add.mutate(); }}>
                    <div className="flex min-w-0 flex-wrap items-start gap-2">
                      <Input className="h-8 w-full bg-background font-mono sm:w-40" value={path} onChange={(event) => setPath(event.target.value)} placeholder="/api" aria-label="Path" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                      <ArrowRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
                      <Select value={target} onValueChange={(value) => { setTarget(value); setTargetPort(String(value === service.id ? service.additional_ports?.[0]?.slot ?? -1 : 0)); }}>
                        <SelectTrigger size="sm" className="w-full bg-background sm:w-48" aria-label="Service"><SelectValue placeholder="Choose a service" /></SelectTrigger>
                        <SelectContent>{targets.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}{s.id === service.id ? " (this service)" : ""}</SelectItem>)}</SelectContent>
                      </Select>
                      {destination && <div className="w-full sm:w-64"><DestinationPortSelect target={destination} slot={Number(targetPort)} own={target === service.id} onChange={(slot) => setTargetPort(String(slot))} disabled={add.isPending} /></div>}
                    </div>
                    <div className="min-w-0">
                      <button type="button" aria-expanded={showOptions} aria-controls="route-options" onClick={() => setShowOptions(!showOptions)} className="group/options flex max-w-full items-center gap-1.5 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", showOptions && "rotate-90")} aria-hidden="true" />
                        <span className="font-medium text-muted-foreground group-hover/options:text-foreground">Options</span>
                        {!showOptions && <span className="truncate text-muted-foreground">{exact ? "Exact" : "Prefix"} · {strip ? "Strip path" : "Keep path"}</span>}
                      </button>
                      {showOptions && (
                        <div id="route-options" role="group" aria-label="Options" className="mt-2 flex flex-wrap gap-2">
                          <Toggle label="Paths matched" value={exact} options={["Prefix", "Exact"]} onChange={setExact} />
                          <Toggle label="Path sent to the service" value={strip} options={["Keep path", "Strip path"]} onChange={setStrip} />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <p className="mr-auto min-w-0 text-xs text-muted-foreground">{exact ? <>Matches <span className="font-mono">{shown}</span> only.</> : <>Matches <span className="font-mono">{shown}</span> and everything under it.</>}</p>
                      <Button type="button" variant="ghost" size="sm" onClick={close}><X /> Cancel</Button>
                      <Button type="submit" size="sm" disabled={!path.trim() || !target || (target === service.id && !(service.additional_ports ?? []).some((p) => p.slot === Number(targetPort))) || add.isPending}>{add.isPending && <Loader2 className="animate-spin" />} Add route</Button>
                    </div>
                  </form>
                </Branch>
              )}
              <Branch last>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border border-transparent py-2 pl-3 text-sm">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <PathLink host={host} path="/" />
                    <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 truncate">{service.name}</span><span className="text-xs text-muted-foreground">{portLabel(service)}</span>
                  </div>
                  {canManage && !adding && <Button variant="outline" size="sm" disabled={targets.length === 0} onClick={() => setAdding(true)}><Plus /> Add route</Button>}
                </div>
              </Branch>
            </ul>
            {!canManage && <p className="mt-2 text-sm text-muted-foreground">Only approved namespace administrators can change routes.</p>}
            {canManage && !services.isLoading && targets.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Add an additional port here or create another public web service to add a path route.</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
