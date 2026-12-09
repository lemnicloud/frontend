import { DocsLink } from "@/components/docs-link";
import { ScheduledJobsPanel } from "@/pages/CronJobs";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Volume } from "@/lib/pb";
import { formatCreditsTrimmed, formatStorage, timeAgo, toVolumeName, VOLUME_NAME } from "@/lib/format";
import { formatStored } from "@/components/volume-meter";
import { errorMessage } from "@/pages/Volumes";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

type Snapshot = {
  id: string;
  name: string;
  created: string;
  desired_state: "present" | "deleted";
  status: "pending" | "ready" | "failed";
  last_error: string;
  size_mb: number;
  unique_bytes: number;
  schedule_id?: string;
};
type SnapshotListing = {
  items: Snapshot[];
  supported: boolean;
  snapshot_used_bytes: number;
  live_used_bytes: number;
  estimated_monthly_usd: number;
};
type Action = { kind: "create" } | { kind: "restore" | "delete"; snapshot: Snapshot };

export function VolumeSnapshots({ ns, volume, writer }: { ns: string; volume: Volume; writer: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [action, setAction] = useState<Action | null>(null);
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const snapshots = useQuery({
    queryKey: ["volume-snapshots", volume.id],
    queryFn: () => pb.send<SnapshotListing>(`/api/volumes/${volume.id}/snapshots`, {}),
    refetchInterval: 60_000,
  });
  useRealtimeInvalidation([{
    collection: "volume_snapshots",
    topic: "*",
    fields: "id,volume,namespace",
    match: (record) => record.volume === volume.id,
    keys: [["volume-snapshots", volume.id], ["volumes"], ["usage"]],
    debounceMs: 2000,
  }], !!volume.id);
  const ready = volume.status === "ready" && volume.desired_state !== "deleted";
  const open = (next: Action) => {
    mutation.reset();
    setName("");
    setSize(next.kind === "restore" ? String(next.snapshot.size_mb) : "");
    setAction(next);
  };
  const mutation = useMutation({
    mutationFn: async (selected: Action) => {
      const base = `/api/volumes/${volume.id}/snapshots`;
      if (selected.kind === "create") return pb.send<Snapshot>(base, { method: "POST", body: { name: name.trim() } });
      if (selected.kind === "delete") return pb.send<void>(`${base}/${selected.snapshot.id}`, { method: "DELETE" });
      return pb.send<Volume>(`${base}/${selected.snapshot.id}/restore`, { method: "POST", body: { name, size_mb: Number(size) } });
    },
    onSuccess: async (result, selected) => {
      setAction(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["volume-snapshots", volume.id] }),
        qc.invalidateQueries({ queryKey: ["volumes"] }),
        qc.invalidateQueries({ queryKey: ["usage"] }),
      ]);
      toast.success(selected.kind === "create" ? "Snapshot queued" : selected.kind === "delete" ? "Snapshot deletion queued" : "Volume restoration started");
      if (selected.kind === "restore" && result) {
        const restored = result as Volume;
        void navigate({ to: "/ns/$ns/storage/$volume/settings", params: { ns, volume: restored.name } });
      }
    },
  });
  if (snapshots.isPending) return <Skeleton className="h-48" />;
  if (snapshots.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Snapshots couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void snapshots.refetch()}>Retry</Button></div>;
  const data = snapshots.data;
  const snapshot = action && action.kind !== "create" ? action.snapshot : undefined;
  const validRestore = !!snapshot && VOLUME_NAME.test(name) && Number.isSafeInteger(Number(size)) && Number(size) >= snapshot.size_mb;
  const unavailable = !ready || !data.supported;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">Snapshot storage<DocsLink path="snapshots/" topic="Snapshots" /></CardTitle>
          <CardDescription>Snapshots share unchanged data. Additional storage they retain counts toward allocated namespace capacity and is included in your storage bill.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div><p className="text-xs text-muted-foreground">Retained by all snapshots</p><p className="mt-1 font-mono text-xl">{formatStored(data.snapshot_used_bytes)}</p></div>
          <div><p className="text-xs text-muted-foreground">Estimated monthly cost at current usage</p><p className="mt-1 font-mono text-xl">${formatCreditsTrimmed(data.estimated_monthly_usd * 1e9)}</p><p className="mt-1 text-xs text-muted-foreground">Included in total storage charges. Estimate assumes 720 hours.</p></div>
        </CardContent>
      </Card>
      <ScheduledJobsPanel ns={ns} volume={volume} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-medium"><History className="size-4" />Snapshots <span className="font-mono text-xs text-muted-foreground">{data.items.length}</span></h2>
        {writer && <Button size="sm" disabled={unavailable} onClick={() => open({ kind: "create" })}><Plus />Create snapshot</Button>}
      </div>
      {writer && unavailable && <p className="text-xs text-muted-foreground">{!ready ? "Snapshots can be created once the volume is ready." : "The volume’s runner must be connected and support snapshots to create or restore one."}</p>}
      {data.items.length === 0 ? (
        <div className="border border-dashed p-8 text-center text-sm text-muted-foreground">No snapshots yet. Create a recovery point for this volume.</div>
      ) : (
        <div className="min-w-0 overflow-x-auto border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/30 text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Created</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead>
            <tbody>{data.items.map((s) => {
              const deleting = s.desired_state === "deleted";
              const status = s.status === "failed" ? "Failed" : deleting ? "Deleting" : s.status === "ready" ? "Ready" : "Creating";
              return <tr key={s.id} className="border-b last:border-0">
                <td className="max-w-80 px-4 py-3"><span className="block truncate font-medium" title={s.name}>{s.name}</span>{s.schedule_id && <span className="text-[10px] text-muted-foreground">Scheduled</span>}{s.last_error && <p role="status" className="mt-1 text-xs text-destructive">{s.last_error}</p>}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground" title={s.created}>{timeAgo(s.created)}</td>
                <td className="px-4 py-3"><span className="inline-flex items-center gap-2 whitespace-nowrap">{s.status !== "failed" && (deleting || s.status === "pending") && <Loader2 className="size-3 animate-spin" />}{status}</span></td>
                <td className="px-4 py-3"><div className="flex justify-end gap-2">{writer && <>
                  <Button variant="outline" size="sm" disabled={unavailable || deleting || s.status !== "ready"} onClick={() => open({ kind: "restore", snapshot: s })}><RotateCcw />Restore</Button>
                  <Button variant="ghost" size="sm" disabled={deleting} aria-label={`Delete ${s.name}`} onClick={() => open({ kind: "delete", snapshot: s })}><Trash2 /></Button>
                </>}</div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
      <Dialog open={!!action} onOpenChange={(value) => { if (!value && !mutation.isPending) setAction(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action?.kind === "create" ? "Create snapshot" : action?.kind === "restore" ? "Restore into a new volume" : "Delete snapshot?"}</DialogTitle>
            <DialogDescription>{action?.kind === "create" ? `Capture a recovery point for ${volume.name}.` : action?.kind === "restore" ? `Create an independent volume from ${snapshot?.name}. It uses the same model and becomes available when restoration finishes.` : `Permanently delete ${snapshot?.name}.`}</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (action) mutation.mutate(action); }}>
            {action?.kind !== "delete" && <div className="grid gap-1.5"><Label htmlFor="snapshot-name">{action?.kind === "restore" ? "New volume name" : "Snapshot name (optional)"}</Label><Input id="snapshot-name" autoFocus maxLength={action?.kind === "restore" ? 63 : 100} value={name} disabled={mutation.isPending} onChange={(event) => setName(action?.kind === "restore" ? toVolumeName(event.target.value) : event.target.value)} placeholder={action?.kind === "restore" ? "restored-data" : "A timestamp is used if left blank"} /></div>}
            {action?.kind === "restore" && <div className="grid gap-1.5"><Label htmlFor="restore-size">Capacity (MiB)</Label><Input id="restore-size" type="number" min={snapshot?.size_mb} step={1} value={size} disabled={mutation.isPending} onChange={(event) => setSize(event.target.value)} /><p className="text-xs text-muted-foreground">At least {formatStorage(snapshot?.size_mb ?? 0)}. Counts toward the namespace’s volume allocation.</p></div>}
            {action?.kind === "delete" && <p className="text-sm text-muted-foreground">Currently {formatStored(snapshot?.unique_bytes ?? 0)} is exclusive to this snapshot. Reclaimed space can change as other snapshots and live data change.</p>}
            {mutation.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(mutation.error)}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setAction(null)}>Cancel</Button>
              <Button type="submit" variant={action?.kind === "delete" ? "destructive" : "default"} disabled={mutation.isPending || (action?.kind === "restore" && !validRestore)}>{mutation.isPending && <Loader2 className="animate-spin" />}{action?.kind === "create" ? "Create snapshot" : action?.kind === "restore" ? "Restore volume" : "Delete snapshot"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
