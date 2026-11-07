import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HardDrive, KeyRound, Link2, Loader2, MoreHorizontal, Plus, Trash2, Unlink } from "lucide-react";
import { usePlatformInfo } from "@/components/service-controls";
import { S3AccessDialog, S3Badge, type S3Level } from "@/components/s3-access";
import { useS3Credentials } from "@/pages/Secrets";
import { toast } from "sonner";
import { pb, currentUser, type MemberInfo, type Model, type Service, type Volume } from "@/lib/pb";
import { formatMemory, toVolumeName, VOLUME_NAME } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { ModelPicker, useModels } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
    refetchInterval: 3000,
    queryFn: () => pb.collection("volumes").getFullList<Volume>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
}

function errorMessage(e: any) {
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
          : ["Preparing", "bg-warning animate-pulse"];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("size-2", tone)} aria-hidden />
      {label}
    </span>
  );
}

/** "12 MB of 1 GB" for a volume. */
export function volumeUsage(v: Volume) {
  return `${formatMemory(Math.round((v.used_bytes ?? 0) / 1048576))} of ${formatMemory(v.size_mb)}`;
}

export function VolumesSection({ ns }: { ns: string }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const volumes = useVolumes(nsId);
  const models = useModels();
  const services = useQuery({
    queryKey: ["services", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  const canBrowse = !!role && role !== "viewer";
  const info = usePlatformInfo();
  const s3 = useS3Credentials(nsId);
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
            {s3.domain && s3.canManage && (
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
        <div className="divide-y border">
          {volumes.data.map((v) => (
            <VolumeRow key={v.id} ns={ns} slug={namespace.data?.slug ?? ""} storageDomain={info.data?.storage_domain ?? ""} volume={v} models={models.data ?? []} services={services.data ?? []} servicesLoaded={services.isSuccess} canBrowse={canBrowse} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
          <div className="brand-gradient flex size-12 items-center justify-center text-white">
            <HardDrive className="size-6" />
          </div>
          <div>
            <h2 className="text-lg">No volumes yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Create a volume for data that has to survive deploys, such as uploads or a database, then attach it to a service.
            </p>
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus /> Create volume
          </Button>
        </div>
      )}

      {nsId && <CreateVolume nsId={nsId} models={models.data ?? []} open={creating} onOpenChange={setCreating} />}
    </section>
  );
}

const dnsLabel = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

function VolumeRow({ ns, slug, storageDomain, volume: v, models, services, servicesLoaded, canBrowse }: { ns: string; slug: string; storageDomain: string; volume: Volume; models: Model[]; services: Service[]; servicesLoaded: boolean; canBrowse: boolean }) {
  const qc = useQueryClient();
  const flags = useMutation({
    mutationFn: (patch: { s3?: boolean; public?: boolean }) => pb.collection("volumes").update(v.id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["volumes"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const [s3Open, setS3Open] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [detaching, setDetaching] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const service = services.find((s) => s.id === v.service);
  const gone = v.desired_state === "deleted";
  const s3Offered = !!storageDomain && !!slug;
  const s3Level: S3Level = !v.s3 ? "off" : v.public ? "public" : "private";
  return (
    <div className={cn("grid items-center gap-4 p-4 transition-colors hover:bg-muted/30 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)_auto]", gone && "opacity-60")}>
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center border bg-muted/30"><HardDrive className="size-4 text-muted-foreground" /></div>
        <div className="min-w-0">
          <h3 className="truncate font-mono text-sm font-medium" title={v.name}>{v.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><VolumeState volume={v} />{s3Offered && <S3Badge level={s3Level} />}</div>
        </div>
      </div>
      <div className="min-w-0 col-start-1 lg:col-auto">
        <p className="font-mono text-xs">{volumeUsage(v)}</p>
        <div className="mt-2 h-1 max-w-44 bg-muted" role="meter" aria-label={`${v.name} disk usage`} aria-valuemin={0} aria-valuemax={Math.max(1, v.size_mb)} aria-valuenow={Math.min(Math.max(1, v.size_mb), (v.used_bytes ?? 0) / 1048576)} aria-valuetext={volumeUsage(v)}><div className="h-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, (v.used_bytes ?? 0) / (v.size_mb * 1048576 || 1) * 100))}%` }} /></div>
      </div>
      <div className="min-w-0 text-sm col-start-1 lg:col-auto">
        {service ? <><Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="inline-flex max-w-full items-center gap-1.5 font-mono text-xs hover:underline"><Link2 className="size-3 shrink-0" /><span className="truncate">{service.name}</span></Link><p className="mt-1 truncate font-mono text-xs text-muted-foreground" title={`/srv/${v.mount_path}`}>/srv/{v.mount_path}</p></> : <span className="text-xs text-muted-foreground">{v.service ? servicesLoaded ? "Attached service unavailable" : "Loading attachment…" : "Not attached"}</span>}
      </div>
      <div className="col-start-2 row-start-1 flex flex-wrap items-center gap-1 lg:col-auto lg:row-auto">
        {canBrowse && v.s3 && v.status === "ready" && !gone && <Button variant="outline" size="sm" asChild><Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: v.name }} search={{ path: "" }}>Browse files</Link></Button>}
        {canBrowse && (!v.s3 || v.status !== "ready" || gone) && <Button variant="outline" size="sm" disabled title={v.status === "ready" && !gone && !v.s3 ? "Turn on S3 to browse files" : "Volume must be ready to browse files"}>Browse files</Button>}
        {!gone && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${v.name}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => setResizing(true)}>Resize volume</DropdownMenuItem>
          {s3Offered && canBrowse && <DropdownMenuItem onSelect={() => setS3Open(true)}><KeyRound />S3 access</DropdownMenuItem>}
          {v.service ? <DropdownMenuItem disabled={!service} onSelect={() => setDetaching(true)}><Unlink />Detach volume</DropdownMenuItem> : <DropdownMenuItem disabled={!servicesLoaded} onSelect={() => setAttaching(true)}><Link2 />Attach to service</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={!!v.service} onSelect={() => setDeleting(true)}><Trash2 />Delete volume</DropdownMenuItem>
          {!!v.service && <p className="px-2 py-1 text-xs text-muted-foreground">Detach before deleting.</p>}
        </DropdownMenuContent></DropdownMenu>}
      </div>
      {v.last_error && <p className="break-words text-xs text-destructive sm:col-span-full">{v.last_error}</p>}
      <ResizeVolume volume={v} open={resizing} onOpenChange={setResizing} />
      <AttachVolume volume={v} services={services} models={models} open={attaching} onOpenChange={setAttaching} />
      {service && <DetachVolume volume={v} serviceName={service.name} open={detaching} onOpenChange={setDetaching} />}
      <DeleteVolume volume={v} open={deleting} onOpenChange={setDeleting} />
      {s3Offered && (
        <S3AccessDialog
          name={v.name}
          endpoint={dnsLabel.test(v.name) ? `https://${v.name}.${slug}.${storageDomain}` : ""}
          level={s3Level}
          open={s3Open}
          pending={flags.isPending}
          onOpenChange={setS3Open}
          onSave={(level) => flags.mutate({ s3: level !== "off", public: level === "public" }, { onSuccess: () => setS3Open(false) })}
        />
      )}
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
          <SelectItem value="MB">MB</SelectItem>
          <SelectItem value="GB">GB</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export function toMB(value: string, unit: Unit) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * units[unit]) : 0;
}

function CreateVolume({ nsId, models, open, onOpenChange }: { nsId: string; models: Model[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [size, setSize] = useState("1");
  const [unit, setUnit] = useState<Unit>("GB");
  // A volume lives on a runner pool. With more than one, the user picks a tier group and the
  // volume goes on its pool; groups on the same pool are interchangeable here.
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
            <Input id="vol-name" className="font-mono" autoFocus value={name} onChange={(e) => setName(toVolumeName(e.target.value))} placeholder="uploads" aria-invalid={!!name && !VOLUME_NAME.test(name)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="vol-size">Size</Label>
            <SizeInput id="vol-size" value={size} unit={unit} onValue={setSize} onUnit={setUnit} />
          </div>
          {pools.size > 1 && (
            <div className="grid gap-1.5">
              <Label>Model</Label>
              <p className="text-xs text-muted-foreground">Only services on the same machines can attach it.</p>
              <ModelPicker models={models} value={chosen?.id ?? ""} onChange={setModelId} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!VOLUME_NAME.test(name) || !sizeMB || !pool || create.isPending}>
              {create.isPending && <Loader2 className="animate-spin" />} Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResizeVolume({ volume: v, open, onOpenChange }: { volume: Volume; open: boolean; onOpenChange: (o: boolean) => void }) {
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
          {sizeMB > 0 && sizeMB < v.size_mb && <p className="text-xs text-destructive">Smaller than {formatMemory(v.size_mb)}.</p>}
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
                      <span className="text-muted-foreground">{formatMemory(v.size_mb)}</span>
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
              {fixedPath ? "This application keeps its data at this path." : "A directory in your repository. Anything the repository has there is hidden while the volume is mounted."}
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

function DeleteVolume({ volume: v, open, onOpenChange }: { volume: Volume; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const remove = useMutation({
    mutationFn: () => pb.collection("volumes").delete(v.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(`Deleting ${v.name}`);
      onOpenChange(false);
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
