import { useNamespaceServices } from "@/hooks/use-namespace-services";
import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, MoreHorizontal, Network as NetworkIcon, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Network, type Service } from "@/lib/pb";
import { checkRange, rangesOverlap, suggestRange, toServiceName } from "@/lib/format";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { EmptyPanel, PageHeader } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { RegionName, RegionPicker, useRegions } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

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
  const services = useNamespaceServices(nsId);
  const [creating, setCreating] = useState(false);

  const canCreate = !!nsId && networks.isSuccess && usage.isSuccess && !atNetworkLimit;

  return (
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader className="min-w-0 flex-1 basis-80" title="Networks" description="Connect services privately with internal DNS. Each network is isolated from the others." />
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-3">
            {usage.data && <span className="text-xs text-muted-foreground">{networkLimit === undefined ? `${networksUsed} networks used · no limit` : `${networksUsed} of ${networkLimit} networks used`}</span>}
            <Button size="sm" disabled={!canCreate} onClick={() => setCreating(true)}>
              <Plus /> Create network
            </Button>
          </div>
          {atNetworkLimit && <p className="text-xs text-muted-foreground">Network limit reached</p>}
          {!canCreate && !atNetworkLimit && !usage.isError && (namespace.isLoading || networks.isLoading || usage.isLoading) && <p className="text-xs text-muted-foreground">Loading limits…</p>}
          {usage.isError && <p role="alert" className="text-xs text-destructive">Network limits couldn’t be loaded. <button className="underline" onClick={() => void usage.refetch()}>Retry</button></p>}
        </div>
      </div>

      {namespace.isError || networks.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          Networks couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void networks.refetch(); }}>Retry</Button>
        </div>
      ) : !nsId || networks.isLoading ? (
        <Skeleton className="h-44" />
      ) : networks.data?.length ? (
        <div className="flex flex-col gap-5">
          {networks.data.map((n) => (
            <NetworkPanel key={n.id} ns={ns} network={n} services={(services.data ?? []).filter((s) => s.network === n.id)} servicesLoaded={services.isSuccess} servicesError={services.isError} onRetryServices={() => void services.refetch()} />
          ))}
        </div>
      ) : (
        <EmptyPanel icon={NetworkIcon} title="No networks yet" description="Create a network to connect your API, database, and workers privately. Add services when you create them or from their settings.">
          {canCreate && <Button size="sm" onClick={() => setCreating(true)}><Plus /> Create network</Button>}
        </EmptyPanel>
      )}

      {nsId && <CreateNetwork nsId={nsId} existing={networks.data ?? []} open={creating} onOpenChange={setCreating} />}
    </div>
  );
}

function NetworkPanel({ ns, network, services, servicesLoaded, servicesError, onRetryServices }: { ns: string; network: Network; services: Service[]; servicesLoaded: boolean; servicesError: boolean; onRetryServices: () => void }) {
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

  async function copyHostname(hostname: string) {
    try {
      await navigator.clipboard.writeText(hostname);
      toast.success("Private hostname copied");
    } catch {
      toast.error("Couldn’t copy the hostname. Select and copy it manually.");
    }
  }

  return (
    <section className="min-w-0 border bg-card" aria-labelledby={`network-${network.id}`}>
      <div className="flex items-start justify-between gap-4 border-b p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={NetworkIcon} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`network-${network.id}`} className="break-all font-mono text-sm font-medium">{network.name}</h2>
              {servicesLoaded && <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{services.length} {services.length === 1 ? "service" : "services"}</span>}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Subnet <span className="ml-1 font-mono text-foreground">{network.ip_range}</span></span>
              {network.region_name && <span className="inline-flex items-center gap-1.5">Region <RegionName name={network.region_name} className="text-foreground" /></span>}
            </p>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${network.name}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem variant="destructive" disabled={!servicesLoaded || services.length > 0 || remove.isPending} onSelect={() => remove.mutate()}><Trash2 />Delete network</DropdownMenuItem>
            <p className="px-2 py-1 text-xs text-muted-foreground">{!servicesLoaded ? "Load attached services before deleting." : services.length > 0 ? "Remove attached services before deleting." : "Only empty networks can be deleted."}</p>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {servicesError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">Attached services couldn’t be loaded.<Button variant="outline" size="sm" onClick={onRetryServices}>Retry</Button></div>
      ) : !servicesLoaded ? (
        <div className="p-4"><Skeleton className="h-12" /></div>
      ) : services.length ? (
        <div>
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(0,2fr)_2rem] gap-4 border-b bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground sm:grid"><span>Service</span><span>Private hostname</span><span /></div>
          <ul className="divide-y">
            {services.map((s) => {
              const hostname = privateName(s.name, network.name);
              return (
                <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-4 gap-y-2 p-4 transition-colors hover:bg-muted/30 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_2rem] sm:px-5">
                  <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="min-w-0 break-all font-mono text-sm font-medium hover:underline">{s.name}</Link>
                  <span className="col-start-1 row-start-2 select-text break-all font-mono text-xs text-muted-foreground sm:col-auto sm:row-auto">{hostname}</span>
                  <Button variant="ghost" size="icon" className="col-start-2 row-start-1 row-span-2 size-8 sm:col-auto sm:row-auto sm:row-span-1" aria-label={`Copy ${hostname}`} title="Copy private hostname" onClick={() => void copyHostname(hostname)}><Copy className="size-3.5" /></Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="px-5 py-8"><p className="text-sm font-medium">No services attached</p><p className="mt-1 text-sm text-muted-foreground">Choose this network from a service’s settings or when creating a service.</p></div>
      )}
    </section>
  );
}

function CreateNetwork({ nsId, existing, open, onOpenChange }: { nsId: string; existing: Network[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [range, setRange] = useState("");
  // A network is in one region, and only services there can join it.
  const regions = useRegions();
  const [regionId, setRegionId] = useState("");
  const region = regions.data?.find((r) => r.id === regionId) ?? regions.data?.[0];
  const suggested = suggestRange(existing.map((n) => n.ip_range));
  const value = range.trim() || suggested;
  const overlap = existing.find((n) => rangesOverlap(n.ip_range, value));
  const problem = checkRange(value) || (overlap ? `Overlaps ${overlap.name} (${overlap.ip_range}).` : "");
  const create = useMutation({
    mutationFn: () => pb.collection("networks").create<Network>({ namespace: nsId, name, ip_range: value, region: region?.id }),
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
      toast.error(data.namespace?.message ?? data.region?.message ?? data.ip_range?.message ?? data.name?.message ?? e.message);
    },
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a network</DialogTitle>
          <DialogDescription>The name, region and IP range can't be changed later.</DialogDescription>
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
            <Input id="net-name" className="font-mono" autoFocus value={name} onChange={(e) => setName(toServiceName(e.target.value))} placeholder="e.g. backend" />
            <p className="text-xs text-muted-foreground">
              Services get names like <span className="font-mono text-foreground">{privateName("api", name || "backend")}</span>
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label>Region</Label>
            {regions.isPending ? <Skeleton className="h-6" /> : region ? <RegionPicker regions={regions.data ?? []} value={region.id} onChange={setRegionId} /> : <p className="text-sm text-muted-foreground">No region is available yet.</p>}
            {(regions.data?.length ?? 0) > 1 && <p className="text-xs text-muted-foreground">Only services in this region can join it.</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="net-range">IP range</Label>
            <Input id="net-range" className="font-mono" value={range} onChange={(e) => setRange(e.target.value)} placeholder={suggested} aria-invalid={!!problem} spellCheck={false} />
            <p className={problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{problem || "A private range from /8 to /28."}</p>
          </div>
          <DialogFooter className="flex-col items-stretch sm:flex-col sm:items-end">
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name || !!problem || !region || create.isPending}>
                {create.isPending && <Loader2 className="animate-spin" />} Create
              </Button>
            </div>
            {(!name || !!problem || !region) && !create.isPending && <p className="text-xs text-muted-foreground">{!name ? "Enter a name first" : problem || "Choose a region"}</p>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
