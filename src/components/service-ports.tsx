import { useEffect, useId, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Network, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type AdditionalPort, type Namespace, type Service } from "@/lib/pb";
import { portNumbers } from "@/lib/service-traffic";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function portsProblem(primary: number, ports: AdditionalPort[]) {
  const used = new Set([primary]);
  for (const port of ports) {
    if (!Number.isInteger(port.port) || port.port < 1 || port.port > 65535) return "Use port numbers between 1 and 65535.";
    if (used.has(port.port)) return "Each port number must be unique, including the primary port.";
    used.add(port.port);
  }
  return "";
}

export function portLabel(service: Pick<Service, "port" | "additional_ports">, slot = 0) {
  if (slot === 0) return `Primary · ${service.port}`;
  const port = service.additional_ports?.find((p) => p.slot === slot);
  return port ? `${port.label ? `${port.label} · ` : ""}Additional port ${slot} · ${port.port}` : `Additional port ${slot}`;
}

export function PrimaryPortInput({ value, onChange, disabled, allowEmpty }: { value: string; onChange: (value: string) => void; disabled?: boolean; allowEmpty?: boolean }) {
  const id = useId();
  const valid = (allowEmpty && !value) || (Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 65535);
  return <div className="grid gap-1.5">
    <Label htmlFor={id}>Primary port</Label>
    <Input id={id} className="font-mono" inputMode="numeric" placeholder={allowEmpty ? "None" : "3000"} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 5))} disabled={disabled} aria-invalid={!valid} />
    <p className="text-xs text-muted-foreground">Exposed as <code>PORT</code>.</p>
  </div>;
}

/** Additional ports use stable slots, just as their environment variable names do. */
export function AdditionalPortsEditor({ ports, onChange, disabled, children, routeCount = 0 }: { ports: AdditionalPort[]; onChange: (ports: AdditionalPort[]) => void; disabled?: boolean; children?: ReactNode; routeCount?: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const update = (slot: number, patch: Partial<AdditionalPort>) => onChange(ports.map((p) => p.slot === slot ? { ...p, ...patch } : p));
  const add = () => {
    const slot = Array.from({ length: 9 }, (_, i) => i + 1).find((n) => !ports.some((p) => p.slot === n));
    if (slot) onChange([...ports, { slot, port: 0, label: "" }].sort((a, b) => a.slot - b.slot));
  };
  return <div className="grid gap-1.5">
    <button type="button" className="flex w-full items-center gap-2 text-left text-sm font-medium" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      Additional ports <span className="text-xs font-normal text-muted-foreground">{routeCount ? `${ports.length} ports · ${routeCount} routes` : ports.length ? `${ports.length} set` : "Optional"}</span>
      <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
    </button>
    {open && <div id={id} className="grid gap-3 pt-2">
      <p className="text-xs text-muted-foreground">Add up to nine HTTP ports. Each slot keeps its environment variable when other ports are removed. Route a path to a port to expose it publicly.</p>
      {ports.map((p) => <div key={p.slot} className="grid gap-3 border p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
        <div className="grid gap-1.5"><Label htmlFor={`${id}-label-${p.slot}`}>Label <span className="text-xs font-normal text-muted-foreground">Optional</span></Label><Input id={`${id}-label-${p.slot}`} value={p.label ?? ""} maxLength={64} placeholder="Metrics" onChange={(e) => update(p.slot, { label: e.target.value })} disabled={disabled} /><code className="text-xs text-muted-foreground">ADDITIONAL_PORT_{p.slot}</code></div>
        <div className="grid gap-1.5"><Label htmlFor={`${id}-port-${p.slot}`}>Port</Label><Input id={`${id}-port-${p.slot}`} inputMode="numeric" className="font-mono" placeholder="9090" value={p.port || ""} onChange={(e) => update(p.slot, { port: Number(e.target.value.replace(/\D/g, "").slice(0, 5)) })} aria-invalid={p.port < 1 || p.port > 65535} disabled={disabled} /></div>
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove additional port ${p.slot}`} onClick={() => onChange(ports.filter((v) => v.slot !== p.slot))} disabled={disabled}><Trash2 /></Button>
      </div>)}
      <Button type="button" variant="outline" size="sm" className="w-fit" onClick={add} disabled={disabled || ports.length >= 9}><Plus />Add port</Button>
      {children}
    </div>}
  </div>;
}

export function PortsCard({ service, namespace }: { service: Service; namespace?: Namespace }) {
  const qc = useQueryClient();
  const me = currentUser();
  const canManage = !!me?.approved && (!!me.superadmin || !!namespace?.admins?.includes(me.id));
  const [port, setPort] = useState(String(service.port));
  const [ports, setPorts] = useState(service.additional_ports ?? []);
  const savedPorts = JSON.stringify(service.additional_ports ?? []);
  useEffect(() => { setPort(String(service.port)); setPorts(JSON.parse(savedPorts)); }, [service.id, service.port, savedPorts]);
  const dirty = Number(port) !== service.port || JSON.stringify(ports) !== savedPorts;
  const problem = !port || Number(port) < 1 || Number(port) > 65535 ? "Use a primary port between 1 and 65535." : portsProblem(Number(port), ports);
  const release = service.expand?.release;
  const pending = !!release && (release.port !== service.port || JSON.stringify(portNumbers(release.additional_ports)) !== JSON.stringify(portNumbers(service.additional_ports)));
  const save = useMutation({
    mutationFn: () => pb.collection("services").update(service.id, { port: Number(port), additional_ports: ports }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["service"] }); qc.invalidateQueries({ queryKey: ["services"] }); toast.success("Ports saved. Redeploy to apply the changes."); },
    onError: (e: any) => toast.error(e?.response?.data?.additional_ports?.message ?? e?.response?.data?.port?.message ?? e.message),
  });
  return <Card className="min-w-0">
    <CardHeader><CardTitle className="flex items-center gap-2"><Network className="size-4 text-primary" />Ports</CardTitle><CardDescription>Your application listens on these ports. Port changes require a redeploy; the primary port determines deployment readiness.</CardDescription></CardHeader>
    <CardContent className="grid gap-5"><div className="max-w-48"><PrimaryPortInput value={port} onChange={setPort} disabled={!canManage || save.isPending} /></div><AdditionalPortsEditor ports={ports} onChange={setPorts} disabled={!canManage || save.isPending} />{problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}{pending && <p role="status" className="text-sm text-muted-foreground">Saved ports differ from the current deployment. Redeploy to apply them.</p>}</CardContent>
    {canManage && <CardFooter><Button disabled={!dirty || !!problem || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />}Save ports</Button></CardFooter>}
  </Card>;
}
