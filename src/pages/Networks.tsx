import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Network as NetworkIcon, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Network, type Service } from "@/lib/pb";
import { checkRange, rangesOverlap, suggestRange, toServiceName } from "@/lib/format";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** The networks of a namespace, by name. */
export function useNetworks(nsId?: string) {
  return useQuery({
    queryKey: ["networks", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("networks").getFullList<Network>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
}

/** A service's name inside its network. */
export function privateName(service: string, network: string) {
  return `${service}.${network}.internal`;
}

export function NetworksPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/networks" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const networks = useNetworks(nsId);
  const usage = useNamespaceUsage(nsId);
  const networkLimit = usage.data?.limits.networks;
  const networksUsed = usage.data?.used.networks ?? networks.data?.length ?? 0;
  const atNetworkLimit = networkLimit !== undefined && networksUsed >= networkLimit;
  const networkLimitNote =
    networkLimit === 0
      ? "This namespace can't have a network."
      : atNetworkLimit
        ? `This namespace can have ${networkLimit === 1 ? "1 network" : `${networkLimit} networks`}.`
        : "";
  const services = useQuery({
    queryKey: ["services", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl">Networks</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">Services in the same network reach each other privately, by name. Services outside a network stay isolated.</p>
          {networkLimitNote && <p className="mt-2 text-sm text-muted-foreground">{networkLimitNote}</p>}
        </div>
        {!!networks.data?.length && (
          <Button size="lg" disabled={atNetworkLimit} onClick={() => setCreating(true)}>
            <Plus /> Create network
          </Button>
        )}
      </div>

      {networks.isLoading ? (
        <Skeleton className="h-40" />
      ) : networks.data?.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
          {networks.data.map((n) => (
            <NetworkCard key={n.id} ns={ns} network={n} services={(services.data ?? []).filter((s) => s.network === n.id)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
          <div className="brand-gradient flex size-12 items-center justify-center text-white">
            <NetworkIcon className="size-6" />
          </div>
          <div>
            <h2 className="text-lg">No networks yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Create a network to let services talk to each other privately, for example an API and the workers behind it.
            </p>
          </div>
          <Button disabled={atNetworkLimit} onClick={() => setCreating(true)}>
            <Plus /> Create network
          </Button>
        </div>
      )}

      {nsId && <CreateNetwork nsId={nsId} existing={networks.data ?? []} open={creating} onOpenChange={setCreating} />}
    </div>
  );
}

function NetworkCard({ ns, network, services }: { ns: string; network: Network; services: Service[] }) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => pb.collection("networks").delete(network.id),
    onSuccess: () => {
      toast.success(`Deleted ${network.name}`);
      qc.invalidateQueries({ queryKey: ["networks"] });
      qc.invalidateQueries({ queryKey: ["usage"] });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-mono">{network.name}</CardTitle>
        <CardDescription className="font-mono">{network.ip_range}</CardDescription>
      </CardHeader>
      <CardContent>
        {services.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {services.map((s) => (
              <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="font-mono hover:underline">
                  {s.name}
                </Link>
                <span className="font-mono text-xs text-muted-foreground">{privateName(s.name, network.name)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No services yet. Add one from its settings, or when you create it.</p>
        )}
      </CardContent>
      <CardFooter className="justify-end border-t">
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button variant="ghost" size="sm" disabled={services.length > 0 || remove.isPending} onClick={() => remove.mutate()}>
                <Trash2 /> Delete
              </Button>
            </span>
          </TooltipTrigger>
          {services.length > 0 && <TooltipContent>Move or delete its services first.</TooltipContent>}
        </Tooltip>
      </CardFooter>
    </Card>
  );
}

function CreateNetwork({ nsId, existing, open, onOpenChange }: { nsId: string; existing: Network[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [range, setRange] = useState("");
  const suggested = suggestRange(existing.map((n) => n.ip_range));
  const value = range.trim() || suggested;
  const overlap = existing.find((n) => rangesOverlap(n.ip_range, value));
  const problem = checkRange(value) || (overlap ? `Overlaps ${overlap.name} (${overlap.ip_range}).` : "");
  const create = useMutation({
    mutationFn: () => pb.collection("networks").create<Network>({ namespace: nsId, name, ip_range: value }),
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ["networks"] });
      qc.invalidateQueries({ queryKey: ["usage"] });
      toast.success(`Created ${n.name}`);
      onOpenChange(false);
      setName("");
      setRange("");
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      toast.error(data.namespace?.message ?? data.ip_range?.message ?? data.name?.message ?? e.message);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a network</DialogTitle>
          <DialogDescription>The name and IP range can't be changed later.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="net-name">Name</Label>
            <Input id="net-name" className="font-mono" autoFocus value={name} onChange={(e) => setName(toServiceName(e.target.value))} placeholder="backend" />
            <p className="text-xs text-muted-foreground">
              Services get names like <span className="font-mono text-foreground">{privateName("api", name || "backend")}</span>
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="net-range">IP range</Label>
            <Input id="net-range" className="font-mono" value={range} onChange={(e) => setRange(e.target.value)} placeholder={suggested} aria-invalid={!!problem} spellCheck={false} />
            <p className={problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{problem || "A private range from /8 to /28."}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name || !!problem || create.isPending}>
              {create.isPending && <Loader2 className="animate-spin" />} Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
