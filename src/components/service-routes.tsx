import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Globe, Loader2, Plus, Route, Trash2, X } from "lucide-react";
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
function PathLink({ host, path }: { host?: string; path: string }) {
  const style = "font-mono font-medium text-primary";
  if (!host) return <span className={style}>{path}</span>;
  // With its slash, so the link doesn't go through the path's redirect.
  const href = `https://${host}${path === "/" ? "/" : `${path}/`}`;
  return <a href={href} target="_blank" rel="noreferrer" className={cn(style, "underline-offset-4 hover:underline")}>{path}</a>;
}

/** Paths on this service's addresses that go to another web service in its namespace, drawn as
    a map: the address at the top, a branch per path, longest first as they're matched, and
    / for everything else, which stays with this service. */
export function RoutesCard({ service, namespace, host }: { service: Service; namespace?: Namespace; host?: string }) {
  const me = currentUser();
  const canManage = !!me?.verified && !!namespace?.admins?.includes(me.id);
  const cache = useQueryClient();
  const key = ["service-routes", service.id];
  const routes = useQuery({
    queryKey: key,
    queryFn: () => pb.collection("service_routes").getFullList<ServiceRoute>({ filter: pb.filter("service = {:id}", { id: service.id }), sort: "path" }),
  });
  const services = useQuery({
    queryKey: ["services", service.namespace, "web"],
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n} && type = 'web'", { n: service.namespace }), sort: "name" }),
  });
  const targets = (services.data ?? []).filter((s) => s.id !== service.id);
  const nameOf = (id: string) => services.data?.find((s) => s.id === id)?.name ?? "…";
  const [adding, setAdding] = useState(false);
  const [path, setPath] = useState("");
  const [target, setTarget] = useState("");
  const [strip, setStrip] = useState(false);
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const close = () => { setAdding(false); setPath(""); setTarget(""); setStrip(false); };
  const add = useMutation({
    mutationFn: () => pb.send<ServiceRoute>(`/api/services/${service.id}/routes`, { method: "POST", body: { path, target, strip_path: strip } }),
    onSuccess: () => { close(); refresh(); toast.success("Route added."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => pb.send(`/api/services/${service.id}/routes/${id}`, { method: "DELETE" }),
    onSuccess: () => { refresh(); toast.success("Route removed."); },
    onError: (error: Error) => toast.error(error.message),
  });
  // Longest first, the order they're matched in.
  const list = [...(routes.data ?? [])].sort((a, b) => b.path.length - a.path.length || a.path.localeCompare(b.path));
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Routes</CardTitle>
        <CardDescription>Send part of this service's traffic to another service in this namespace.</CardDescription>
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
                        <PathLink host={host} path={route.path} />
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 truncate font-medium">{nameOf(route.target)}</span>
                        {route.strip_path && <span className="shrink-0 text-xs text-muted-foreground">Strip path</span>}
                      </div>
                    </div>
                    {canManage && <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" disabled={remove.isPending} onClick={() => remove.mutate(route.id)} aria-label={`Remove the route for ${route.path}`}><Trash2 /></Button>}
                  </div>
                </Branch>
              ))}
              {adding && (
                <Branch active>
                  <form className="grid grid-cols-[minmax(0,1fr)] gap-3 border border-dashed border-primary/50 bg-primary/5 p-3" onSubmit={(event) => { event.preventDefault(); add.mutate(); }}>
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Input className="h-8 w-full bg-background font-mono sm:w-40" value={path} onChange={(event) => setPath(event.target.value)} placeholder="/api" aria-label="Path" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                      <ArrowRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
                      <Select value={target} onValueChange={setTarget}>
                        <SelectTrigger size="sm" className="w-full bg-background sm:w-48" aria-label="Service"><SelectValue placeholder="Choose a service" /></SelectTrigger>
                        <SelectContent>{targets.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                      </Select>
                      <div role="radiogroup" aria-label="Path sent to the service" className="inline-grid grid-cols-2 border bg-background text-xs max-sm:w-full">
                        {[{ value: false, label: "Keep path" }, { value: true, label: "Strip path" }].map((option) => (
                          <button key={option.label} type="button" role="radio" aria-checked={strip === option.value} onClick={() => setStrip(option.value)} className={cn("h-8 px-3 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset", strip === option.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{option.label}</button>
                        ))}
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={close}><X /> Cancel</Button>
                      <Button type="submit" size="sm" disabled={!path.trim() || !target || add.isPending}>{add.isPending && <Loader2 className="animate-spin" />} Add route</Button>
                    </div>
                  </form>
                </Branch>
              )}
              <Branch last>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border border-transparent py-2 pl-3 text-sm">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <PathLink host={host} path="/" />
                    <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 truncate">{service.name}</span>
                  </div>
                  {canManage && !adding && targets.length > 0 && <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Add route</Button>}
                </div>
              </Branch>
            </ul>
            {!canManage ? <p className="mt-2 text-sm text-muted-foreground">Only verified namespace administrators can change routes.</p>
              : targets.length === 0 && !services.isLoading && <p className="mt-2 text-sm text-muted-foreground">Create another web service in this namespace to add a route.</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
