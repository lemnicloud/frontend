import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Route, Trash2 } from "lucide-react";
import { pb, type AdditionalPort, type Service } from "@/lib/pb";
import { ownServiceTarget, type CreationRoute } from "@/lib/service-traffic";
import { portLabel } from "@/components/service-ports";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function CreationRoutesEditor({ namespaceId, name, primary, ports, routes, onChange, disabled }: { namespaceId?: string; name: string; primary: number; ports: AdditionalPort[]; routes: CreationRoute[]; onChange: (routes: CreationRoute[]) => void; disabled?: boolean }) {
  const id = useId();
  const services = useQuery({
    queryKey: ["services", namespaceId, "web"], enabled: !!namespaceId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n} && type = 'web'", { n: namespaceId }), sort: "name" }),
  });
  const own = { id: ownServiceTarget, name: name || "This service", port: primary, additional_ports: ports };
  const targets = [own, ...(services.data ?? [])];
  const update = (index: number, patch: Partial<CreationRoute>) => onChange(routes.map((route, at) => at === index ? { ...route, ...patch } : route));
  return <div className="mt-2 grid gap-3 border-t pt-4">
    <div><h3 className="flex items-center gap-2 text-sm font-medium"><Route className="size-4 text-primary" />Routes</h3><p className="mt-1 text-xs text-muted-foreground">Route paths to this service’s ports or another web service’s primary port. Other requests go to this service’s primary port.</p></div>
    {services.isError && <p role="alert" className="text-xs text-destructive">Other services couldn’t be loaded. You can still route to this service’s ports.</p>}
    {routes.map((route, index) => {
      const target = targets.find((s) => s.id === route.target);
      const slots = route.target === ownServiceTarget ? [0, ...ports.map((p) => p.slot)] : [0];
      return <div key={index} className="grid gap-3 border p-3">
        <div className="flex items-end gap-2"><div className="grid min-w-0 flex-1 gap-1.5"><Label htmlFor={`${id}-path-${index}`}>Path</Label><Input id={`${id}-path-${index}`} className="font-mono" placeholder="/metrics" value={route.path} onChange={(e) => update(index, { path: e.target.value })} disabled={disabled} autoCapitalize="none" autoCorrect="off" spellCheck={false} /></div><Button type="button" variant="ghost" size="icon" aria-label={`Remove route ${index + 1}`} onClick={() => onChange(routes.filter((_, at) => at !== index))} disabled={disabled}><Trash2 /></Button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5"><Label htmlFor={`${id}-target-${index}`}>Service</Label><Select value={route.target} onValueChange={(value) => update(index, { target: value, target_port: 0 })} disabled={disabled}><SelectTrigger id={`${id}-target-${index}`} className="w-full"><SelectValue placeholder="Choose a service" /></SelectTrigger><SelectContent>{targets.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}{s.id === ownServiceTarget ? " (this service)" : ""}</SelectItem>)}</SelectContent></Select></div>
          <div className="grid gap-1.5"><Label htmlFor={`${id}-port-${index}`}>Destination port</Label><Select value={slots.includes(route.target_port) ? String(route.target_port) : ""} onValueChange={(value) => update(index, { target_port: Number(value) })} disabled={disabled}><SelectTrigger id={`${id}-port-${index}`} className="w-full"><SelectValue placeholder="Choose a port" /></SelectTrigger><SelectContent>{target && slots.map((slot) => <SelectItem key={slot} value={String(slot)}>{portLabel(target, slot)}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2"><Label className="flex items-center gap-2"><Checkbox checked={route.exact} onCheckedChange={(value) => update(index, { exact: value === true })} disabled={disabled} />Exact path</Label><Label className="flex items-center gap-2"><Checkbox checked={route.strip_path} onCheckedChange={(value) => update(index, { strip_path: value === true })} disabled={disabled} />Strip path</Label></div>
      </div>;
    })}
    <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => onChange([...routes, { path: "", target: ownServiceTarget, target_port: ports[0]?.slot ?? 0, exact: false, strip_path: false }])} disabled={disabled || routes.length >= 20}><Plus />Add route</Button>
  </div>;
}
