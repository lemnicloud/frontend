import { useNamespaceServices } from "@/hooks/use-namespace-services";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { formatStored } from "@/components/volume-meter";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, HardDrive, KeyRound, Link2, Loader2, Plus, Trash2 } from "lucide-react";
import { S3Badge, type S3Level } from "@/components/s3-access";
import { useS3Credentials } from "@/pages/Secrets";
import { toast } from "sonner";
import { pb, type Model, type Region, type Service, type Volume } from "@/lib/pb";
import { formatStorage, toVolumeName, VOLUME_NAME } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";
import { useNamespace } from "@/pages/Overview";
import { ModelPicker, modelsInRegion, RegionName, RegionPicker, useModels, useRegions } from "@/components/service-controls";
import { EmptyPanel } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

/** A namespace's volumes, by name, refreshed while any is changing. */
export function useVolumes(nsId?: string) {
  return useQuery({
    queryKey: ["volumes", nsId],
    enabled: !!nsId,
    refetchInterval: 60_000,
    queryFn: () => pb.collection("volumes").getFullList<Volume>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
}

export function useVolumesRealtime(nsId?: string) {
  useRealtimeInvalidation([{
    collection: "volumes",
    topic: "*",
    fields: "id,namespace",
    match: (record) => record.namespace === nsId,
    keys: [["volumes", nsId]],
    debounceMs: 2000,
  }], !!nsId);
}

export function errorMessage(e: any) {
  const data = e?.response?.data ?? {};
  const field = Object.keys(data)[0];
  return field ? data[field].message : (e?.response?.message ?? e.message);
}

export function VolumeState({ volume }: { volume: Volume }) {
  const [label, tone] =
    volume.desired_state === "deleted"
      ? ["Deleting", "bg-muted-foreground"]
      : volume.status === "ready"
        ? ["Ready", "bg-success"]
        : volume.status === "failed"
          ? ["Failed", "bg-destructive"]
          : [volume.restore_snapshot ? "Restoring" : "Preparing", "bg-warning animate-pulse"];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("size-2", tone)} aria-hidden />
      {label}
    </span>
  );
}

/** Live data against the individual volume ceiling, with retained snapshot storage separately. */
export function volumeUsage(v: Volume) {
  return `${formatStored(Math.max(0, (v.used_bytes ?? 0) - (v.snapshot_used_bytes ?? 0)))} of ${formatStorage(v.size_mb)} live${v.snapshot_used_bytes ? ` · ${formatStored(v.snapshot_used_bytes)} snapshots` : ""}`;
}

export function VolumesSection({ ns }: { ns: string }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const volumes = useVolumes(nsId);
  useVolumesRealtime(nsId);
  const models = useModels();
  const regions = useRegions();
  const services = useNamespaceServices(nsId);
  const s3 = useS3Credentials(nsId);
  // S3 gets a column when any volume is in a region that offers it.
  const slug = namespace.data?.slug ?? "";
  const s3Column = !!slug && !!volumes.data?.some((v) => v.s3_domain);
  const [creating, setCreating] = useState(false);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium">Volumes {volumes.isSuccess && <span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{volumes.data.length}</span>}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Persistent disks for databases, uploads, and application data.
          </p>
        </div>
        {nsId && (
          <div className="flex flex-wrap items-center gap-2">
            {s3.s3Regions.length > 0 && s3.canManage && (
              <Button variant="outline" size="sm" asChild>
                <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind: "s3" }}><KeyRound /> Manage credentials</Link>
              </Button>
            )}
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus /> Create volume
            </Button>
          </div>
        )}
      </div>

      {namespace.isError || volumes.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">Volumes couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void volumes.refetch(); }}>Retry</Button></div>
      ) : !nsId || volumes.isLoading ? (
        <Skeleton className="h-40" />
      ) : volumes.data?.length ? (
        <div className={listFrame}>
          {/* Column names for the wide layout. Each row stacks and labels itself when narrow. */}
          <div aria-hidden className={cn("hidden items-center gap-4 lg:grid", listHeader, volumeColumns(s3Column))}>
            <span>Volume</span>
            <span>Status</span>
            <span>Usage</span>
            <span>Attached to</span>
            <span>Region</span>
            {s3Column && <span>S3 access</span>}
            <span className="size-4" />
          </div>
          <div className="divide-y">
            {volumes.data.map((v) => (
              <VolumeRow key={v.id} ns={ns} slug={slug} s3Column={s3Column} volume={v} services={services.data ?? []} servicesLoaded={services.isSuccess} />
            ))}
          </div>
        </div>
      ) : (
        <EmptyPanel icon={HardDrive} title="No volumes yet" description="Create a volume for data that has to survive deploys, such as uploads or a database, then attach it to a service.">
          <Button onClick={() => setCreating(true)}>
            <Plus /> Create volume
          </Button>
        </EmptyPanel>
      )}

      {nsId && <CreateVolume nsId={nsId} models={models.data ?? []} regions={regions.data ?? []} open={creating} onOpenChange={setCreating} />}
    </section>
  );
}


/** The wide layout's columns, shared by the header and every row. */
function volumeColumns(s3: boolean) {
  return s3 ? "lg:grid-cols-[minmax(0,1fr)_8rem_11rem_minmax(0,1fr)_9rem_8rem_auto]" : "lg:grid-cols-[minmax(0,1fr)_8rem_11rem_minmax(0,1fr)_9rem_auto]";
}

/** One volume in the list. The whole row opens the volume's page. */
function VolumeRow({ ns, slug, s3Column, volume: v, services, servicesLoaded }: { ns: string; slug: string; s3Column: boolean; volume: Volume; services: Service[]; servicesLoaded: boolean }) {
  const service = services.find((s) => s.id === v.service);
  const gone = v.desired_state === "deleted";
  const s3Offered = !!v.s3_domain && !!slug;
  const s3Level: S3Level = !v.s3 ? "off" : v.public ? "public" : "private";
  return (
    <div className={cn("group relative grid items-center gap-4 p-4 transition-colors hover:bg-muted/20 sm:px-5 grid-cols-[minmax(0,1fr)_auto]", volumeColumns(s3Column), gone && "opacity-60")}>
      <div className="flex min-w-0 items-center gap-3">
        <IconTile icon={HardDrive} />
        <div className="min-w-0">
          {/* The link covers the row; the service link below sits above it. */}
          <h3 className="truncate font-mono text-sm font-medium" title={v.name}><Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: v.name }} search={{ path: "" }} className="group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{v.name}</Link></h3>
          {s3Offered && <div className="mt-1 lg:hidden"><S3Badge level={s3Level} /></div>}
        </div>
      </div>
      <div className="min-w-0 col-start-1 lg:col-auto"><VolumeState volume={v} /></div>
      <div className="min-w-0 col-start-1 lg:col-auto">
        <p className="font-mono text-xs">{volumeUsage(v)}</p>
        <div className="mt-2 h-1 max-w-44 bg-muted" role="meter" aria-label={`${v.name} disk usage`} aria-valuemin={0} aria-valuemax={Math.max(1, v.size_mb)} aria-valuenow={Math.min(Math.max(1, v.size_mb), Math.max(0, (v.used_bytes ?? 0) - (v.snapshot_used_bytes ?? 0)) / 1048576)} aria-valuetext={volumeUsage(v)}><div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, Math.max(0, (v.used_bytes ?? 0) - (v.snapshot_used_bytes ?? 0)) / (v.size_mb * 1048576 || 1) * 100))}%` }} /></div>
      </div>
      <div className="min-w-0 text-sm col-start-1 lg:col-auto">
        {service ? <><Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="relative z-10 inline-flex max-w-full items-center gap-1.5 font-mono text-xs hover:underline"><Link2 className="size-3 shrink-0" /><span className="truncate">{service.name}</span></Link><p className="mt-1 truncate font-mono text-xs text-muted-foreground" title={`/srv/${v.mount_path}`}>/srv/{v.mount_path}</p></> : <span className="text-xs text-muted-foreground">{v.service ? servicesLoaded ? "Attached service unavailable" : "Loading attachment…" : "Not attached"}</span>}
      </div>
      <div className="min-w-0 text-xs col-start-1 lg:col-auto">{v.region_name ? <RegionName name={v.region_name} className="max-w-full" /> : <span className="text-muted-foreground">—</span>}</div>
      {/* Wide screens give S3 its own column, off included, so it can be read down the list. */}
      {s3Column && <div className="hidden min-w-0 lg:block">{s3Offered && <S3Badge level={s3Level} showOff bare />}</div>}
      <ChevronRight aria-hidden className="col-start-2 row-start-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground lg:col-auto lg:row-auto" />
      {v.last_error && <p className="break-words text-xs text-destructive sm:col-span-full">{v.last_error}</p>}
    </div>
  );
}

const units = { MB: 1, GB: 1024 } as const;
export type Unit = keyof typeof units;

export function SizeInput({ value, unit, onValue, onUnit, id }: { value: string; unit: Unit; onValue: (v: string) => void; onUnit: (u: Unit) => void; id: string }) {
  return (
    <div className="flex gap-2">
      <Input id={id} className="font-mono" inputMode="decimal" value={value} onChange={(e) => onValue(e.target.value.replace(/[^0-9.]/g, ""))} />
      <Select value={unit} onValueChange={(u) => onUnit(u as Unit)}>
        <SelectTrigger className="w-24" aria-label="Unit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="MB">MiB</SelectItem>
          <SelectItem value="GB">GiB</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function toMB(value: string, unit: Unit) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * units[unit]) : 0;
}

function CreateVolume({ nsId, models: allModels, regions: allRegions, open, onOpenChange }: { nsId: string; models: Model[]; regions: Region[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [size, setSize] = useState("1");
  const [unit, setUnit] = useState<Unit>("GB");
  // A volume is in a region, on one of its runner pools. With more than one pool there, the user
  // picks a tier group and the volume goes on its pool; groups on the same pool are interchangeable.
  const regions = allRegions.filter((r) => allModels.some((m) => m.region?.id === r.id));
  const [regionId, setRegionId] = useState("");
  const region = regions.find((r) => r.id === regionId) ?? regions[0];
  const models = modelsInRegion(allModels, region?.id);
  const [modelId, setModelId] = useState("");
  const pools = new Set(models.map((m) => m.pool));
  const chosen = models.find((m) => m.id === modelId) ?? models[0];
  const pool = chosen?.pool ?? "";
  const sizeMB = toMB(size, unit);
  const create = useMutation({
    mutationFn: () => pb.collection("volumes").create<Volume>({ namespace: nsId, name, pool, size_mb: sizeMB }),
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(`Created ${v.name}`);
      onOpenChange(false);
      setName("");
    },
    onError: (e: any) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a volume</DialogTitle>
          <DialogDescription>Space is used as data is written, up to the size. Volumes can grow later, never shrink.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="vol-name">Name</Label>
            <Input id="vol-name" className="font-mono" autoFocus value={name} onChange={(e) => setName(toVolumeName(e.target.value))} placeholder="e.g. uploads" aria-invalid={!!name && !VOLUME_NAME.test(name)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vol-size">Size</Label>
            <SizeInput id="vol-size" value={size} unit={unit} onValue={setSize} onUnit={setUnit} />
          </div>
          {region && (
            <div className="grid gap-1.5">
              <Label>Region</Label>
              {regions.length > 1 && <p className="text-xs text-muted-foreground">Only services in the same region can attach it.</p>}
              <RegionPicker regions={regions} value={region.id} onChange={setRegionId} />
            </div>
          )}
          {pools.size > 1 && (
            <div className="grid gap-1.5">
              <Label>Model</Label>
              <p className="text-xs text-muted-foreground">Only services on the same machines can attach it.</p>
              <ModelPicker models={models} value={chosen?.id ?? ""} onChange={setModelId} />
            </div>
          )}
          <DialogFooter className="flex-col items-stretch sm:flex-col sm:items-end">
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!VOLUME_NAME.test(name) || !sizeMB || !pool || create.isPending}>
                {create.isPending && <Loader2 className="animate-spin" />} Create
              </Button>
            </div>
            {(!VOLUME_NAME.test(name) || !sizeMB || !pool) && !create.isPending && (
              <p className="text-xs text-muted-foreground">{!VOLUME_NAME.test(name) ? "Enter a valid volume name" : !sizeMB ? "Choose a size" : !region ? "No region is available" : "Choose a model"}</p>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResizeVolume({ volume: v, open, onOpenChange }: { volume: Volume; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [size, setSize] = useState(String(v.size_mb >= 1024 && v.size_mb % 1024 === 0 ? v.size_mb / 1024 : v.size_mb));
  const [unit, setUnit] = useState<Unit>(v.size_mb >= 1024 && v.size_mb % 1024 === 0 ? "GB" : "MB");
  const sizeMB = toMB(size, unit);
  const save = useMutation({
    mutationFn: () => pb.collection("volumes").update(v.id, { size_mb: sizeMB }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(`Resized ${v.name}`);
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resize {v.name}</DialogTitle>
          <DialogDescription>Volumes can only grow. It takes effect right away, without a restart.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="vol-resize">Size</Label>
          <SizeInput id="vol-resize" value={size} unit={unit} onValue={setSize} onUnit={setUnit} />
          {sizeMB > 0 && sizeMB < v.size_mb && <p className="text-xs text-destructive">Smaller than {formatStorage(v.size_mb)}.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!sizeMB || sizeMB <= v.size_mb || save.isPending} onClick={() => save.mutate()}>
            Resize
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Attaches a volume to a service of its model, at a path under /srv. */
export function AttachVolume({
  volume,
  volumes,
  service,
  services,
  models,
  open,
  onOpenChange,
}: {
  volume?: Volume;
  volumes?: Volume[];
  service?: Service;
  services?: Service[];
  models: Model[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [volumeId, setVolumeId] = useState(volume?.id ?? "");
  const [serviceId, setServiceId] = useState(service?.id ?? "");
  const [path, setPath] = useState(volume ? volume.name : "");
  const target = volume ?? volumes?.find((v) => v.id === volumeId);
  const tierPool = (s: Service) => models.find((m) => m.tiers.some((t) => t.id === s.tier))?.pool;
  const chosen = service ?? (services ?? []).find((s) => s.id === serviceId);
  const fixedPath = chosen ? models.flatMap((m) => m.runtimes).find((r) => r.id === chosen.runtime)?.required_mount_path ?? "" : "";
  const candidates = (services ?? []).filter((s) => !target || tierPool(s) === target.pool);
  const save = useMutation({
    mutationFn: () => pb.collection("volumes").update(target!.id, { service: service?.id ?? serviceId, mount_path: fixedPath || path }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["volumes"] });
      qc.invalidateQueries({ queryKey: ["service"] });
      toast.success(`Attached ${target!.name}. The service restarts with it.`);
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{volume ? `Attach ${volume.name}` : "Attach a volume"}</DialogTitle>
          <DialogDescription>The service restarts with the volume mounted. A service with a volume runs at most one cell.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {!volume && (
            <div className="grid gap-1.5">
              <Label>Volume</Label>
              <Select value={volumeId} onValueChange={(id) => {
                setVolumeId(id);
                if (!path) setPath(volumes?.find((v) => v.id === id)?.name ?? "");
              }}>
                <SelectTrigger aria-label="Volume">
                  <SelectValue placeholder="Choose a volume" />
                </SelectTrigger>
                <SelectContent>
                  {(volumes ?? []).map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      <span className="font-mono">{v.name}</span>
                      <span className="text-muted-foreground">{formatStorage(v.size_mb)}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!service && (
            <div className="grid gap-1.5">
              <Label>Service</Label>
              {candidates.length ? (
                <Select value={serviceId} onValueChange={setServiceId}>
                  <SelectTrigger aria-label="Service">
                    <SelectValue placeholder="Choose a service" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        <span className="font-mono">{s.name}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">No service in this namespace runs on the same machines as this volume.</p>
              )}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="vol-path">Path</Label>
            <div className="flex items-center gap-1 font-mono text-sm">
              <span className="text-muted-foreground">/srv/</span>
              <Input id="vol-path" className="font-mono" value={fixedPath || path} onChange={(e) => setPath(e.target.value)} placeholder="uploads" spellCheck={false} disabled={!!fixedPath} />
            </div>
            <p className="text-xs text-muted-foreground">
              {fixedPath ? "This service keeps its data at this path." : "A directory in your repository. Anything the repository has there is hidden while the volume is mounted."}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!target || !(service?.id ?? serviceId) || !path.trim() || save.isPending} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="animate-spin" />} Attach
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DetachVolume({ volume: v, serviceName, open, onOpenChange }: { volume: Volume; serviceName: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const detach = useMutation({
    mutationFn: () => pb.collection("volumes").update(v.id, { service: "", mount_path: "" }),
    onSuccess: () => {
      toast.success(`Detached ${v.name}`);
      qc.invalidateQueries({ queryKey: ["volumes"] });
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Detach {v.name}?</DialogTitle>
          <DialogDescription>
            <span className="font-mono text-foreground">{serviceName}</span> restarts without it. The data stays on the volume.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={detach.isPending} onClick={() => detach.mutate()}>
            {detach.isPending && <Loader2 className="animate-spin" />} Detach
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteVolume({ volume: v, open, onOpenChange, onDeleted }: { volume: Volume; open: boolean; onOpenChange: (o: boolean) => void; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const remove = useMutation({
    mutationFn: () => pb.collection("volumes").delete(v.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(`Deleting ${v.name}`);
      onOpenChange(false);
      onDeleted?.();
    },
    onError: (e: any) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {v.name}?</DialogTitle>
          <DialogDescription>
            Its data is destroyed and can't be recovered. Type <span className="font-mono text-foreground">{v.name}</span> to confirm.
          </DialogDescription>
        </DialogHeader>
        <Input className="font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={confirm !== v.name || remove.isPending} onClick={() => remove.mutate()}>
            <Trash2 /> Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
