import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, History, Loader2, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type MemberInfo, type Volume } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { errorMessage, useVolumes } from "@/pages/Volumes";
import { PageHeader } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

type ScheduledJob = {
  id: string;
  name: string;
  kind: string;
  target_id: string;
  expression: string;
  timezone: string;
  enabled: boolean;
  config: { keep_last?: number };
  next_run: string;
  last_run: string;
  last_status: string;
  last_error: string;
  maintenance_error: string;
};
type JobRun = {
  id: string;
  scheduled_for: string;
  started_at: string;
  finished_at: string;
  status: "running" | "succeeded" | "failed" | "skipped";
  message: string;
  result_id: string;
};
type JobDraft = Pick<ScheduledJob, "name" | "kind" | "target_id" | "expression" | "timezone" | "enabled" | "config">;
const newDraft = (volume?: Volume): JobDraft => ({ name: volume ? `${volume.name} snapshots`.slice(0, 60) : "", kind: "volume.snapshot", target_id: volume?.id ?? "", expression: "0 0 * * *", timezone: "UTC", enabled: true, config: { keep_last: 0 } });
const payload = (job: ScheduledJob): JobDraft => ({ name: job.name, kind: job.kind, target_id: job.target_id, expression: job.expression, timezone: job.timezone, enabled: job.enabled, config: job.config });

function dateLabel(value: string, timeZone?: string) {
  return value ? new Date(value.replace(" ", "T")).toLocaleString(undefined, timeZone ? { timeZone, timeZoneName: "short" } : undefined) : "—";
}
function RunStatus({ status }: { status: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 text-xs capitalize", status === "failed" ? "text-destructive" : status === "succeeded" ? "text-success" : "text-muted-foreground")}>{status === "running" && <Loader2 className="size-3 animate-spin" />}{status || "Not run yet"}</span>;
}

export function CronJobsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/cron" });
  return <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6"><PageHeader title="Scheduled jobs" description="Schedule recurring platform tasks and track their results." /><ScheduledJobsPanel ns={ns} /></div>;
}

/** Shared namespace management and per-volume scheduling; future job kinds share this list. */
export function ScheduledJobsPanel({ ns, volume }: { ns: string; volume?: Volume }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const qc = useQueryClient();
  const volumes = useVolumes(nsId);
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  const writer = !!role && role !== "viewer";
  const jobs = useQuery({ queryKey: ["scheduled-jobs", nsId], enabled: !!nsId, queryFn: () => pb.send<ScheduledJob[]>(`/api/namespaces/${nsId}/scheduled-jobs`, {}), refetchInterval: 5000 });
  const [editor, setEditor] = useState<{ job?: ScheduledJob } | null>(null);
  const [draft, setDraft] = useState<JobDraft>(newDraft(volume));
  const [remove, setRemove] = useState<ScheduledJob | null>(null);
  const [history, setHistory] = useState<ScheduledJob | null>(null);
  const runs = useQuery({ queryKey: ["scheduled-job-runs", history?.id], enabled: !!nsId && !!history, queryFn: () => pb.send<JobRun[]>(`/api/namespaces/${nsId}/scheduled-jobs/${history!.id}/runs`, {}), refetchInterval: history ? 5000 : false });
  const refresh = async () => { await Promise.all([qc.invalidateQueries({ queryKey: ["scheduled-jobs", nsId] }), qc.invalidateQueries({ queryKey: ["scheduled-job-runs"] }), qc.invalidateQueries({ queryKey: ["volume-snapshots"] })]); };
  const save = useMutation({
    mutationFn: ({ job, body }: { job?: ScheduledJob; body: JobDraft }) => pb.send<ScheduledJob>(`/api/namespaces/${nsId}/scheduled-jobs${job ? `/${job.id}` : ""}`, { method: job ? "PUT" : "POST", body }),
    onSuccess: async () => { setEditor(null); await refresh(); toast.success("Schedule saved"); },
  });
  const runNow = useMutation({
    mutationFn: (job: ScheduledJob) => pb.send<JobRun>(`/api/namespaces/${nsId}/scheduled-jobs/${job.id}/run`, { method: "POST" }),
    onSuccess: async (run) => { await refresh(); if (run.status === "failed" || run.status === "skipped") toast.error(run.message); else toast.success("Job started"); },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const deleting = useMutation({
    mutationFn: (job: ScheduledJob) => pb.send<void>(`/api/namespaces/${nsId}/scheduled-jobs/${job.id}`, { method: "DELETE" }),
    onSuccess: async () => { setRemove(null); await refresh(); toast.success("Schedule deleted"); },
  });
  const edit = (job?: ScheduledJob) => { save.reset(); setDraft(job ? payload(job) : newDraft(volume)); setEditor({ job }); };
  const pause = async (job: ScheduledJob) => {
    try { await save.mutateAsync({ job, body: { ...payload(job), enabled: !job.enabled } }); }
    catch (error) { toast.error(errorMessage(error)); }
  };
  const busy = save.isPending || runNow.isPending || deleting.isPending;
  const items = (jobs.data ?? []).filter((job) => !volume || (job.kind === "volume.snapshot" && job.target_id === volume.id));
  const targetName = (id: string) => volumes.data?.find((v) => v.id === id)?.name ?? "Volume unavailable";
  const valid = draft.name.trim().length > 0 && !!draft.target_id && !!draft.expression.trim() && !!draft.timezone.trim() && Number.isInteger(draft.config.keep_last) && (draft.config.keep_last ?? -1) >= 0 && (draft.config.keep_last ?? 0) <= 10000;
  if (namespace.isError || jobs.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Schedules couldn’t be loaded.<Button size="sm" variant="outline" onClick={() => { void namespace.refetch(); void jobs.refetch(); }}>Retry</Button></div>;
  if (!nsId || jobs.isPending) return <Skeleton className="h-40" />;
  return <>
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Clock3 className="size-4 shrink-0" />{volume ? "Automatic snapshots" : "Schedules"}</CardTitle>
        <CardDescription>{volume ? "Create snapshots on a schedule, with optional retention." : "Automatic volume snapshots are the first supported job type."}</CardDescription>
        {writer && <CardAction><Button size="sm" disabled={busy || !!volume && volume.desired_state === "deleted"} onClick={() => edit()}><Plus />Add schedule</Button></CardAction>}
      </CardHeader>
      <CardContent className="min-w-0">
        {!items.length ? <p className="border border-dashed p-6 text-center text-sm text-muted-foreground">No schedules yet. Snapshots are kept until you delete them unless you set a retention limit.</p> : <div className="divide-y border">{items.map((job) => <div key={job.id} className="flex min-w-0 flex-wrap items-start justify-between gap-4 p-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2"><span className="break-words text-sm font-medium">{job.name}</span><span className="border px-1.5 py-0.5 text-[10px] text-muted-foreground">{job.enabled ? "Enabled" : "Paused"}</span></div>
            <p className="text-xs text-muted-foreground">{job.kind === "volume.snapshot" ? <>Snapshot · {volumes.data?.some((v) => v.id === job.target_id) ? <Link to="/ns/$ns/storage/$volume/snapshots" params={{ ns, volume: targetName(job.target_id) }} className="font-mono hover:underline">{targetName(job.target_id)}</Link> : <span>{volumes.isPending ? "Loading volume…" : "Volume unavailable"}</span>} · {job.config.keep_last ? `Keep latest ${job.config.keep_last} from this schedule` : "Keep all snapshots"}</> : job.kind}</p>
            <p className="flex flex-wrap gap-x-2 font-mono text-xs"><span>{job.expression}</span><span className="text-muted-foreground">{job.timezone}</span></p>
            <p className="text-xs text-muted-foreground">Next: {job.enabled ? dateLabel(job.next_run, job.timezone) : "Paused"} · Last: {job.last_run ? timeAgo(job.last_run) : "Never"}</p>
            <RunStatus status={job.last_status} />
            {job.last_error && <p className="text-xs text-destructive">{job.last_error}</p>}
            {job.maintenance_error && <p className="text-xs text-warning">{job.maintenance_error}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setHistory(job)}><History className="size-4" />History</Button>
            {writer && <>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => runNow.mutate(job)}><Play className="size-4" />Run now</Button>
              <Button variant="ghost" size="icon" aria-label={`${job.enabled ? "Pause" : "Resume"} ${job.name}`} disabled={busy} onClick={() => void pause(job)}>{job.enabled ? <Pause /> : <Play />}</Button>
              <Button variant="ghost" size="icon" aria-label={`Edit ${job.name}`} disabled={busy} onClick={() => edit(job)}><Pencil /></Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${job.name}`} disabled={busy} onClick={() => { deleting.reset(); setRemove(job); }}><Trash2 /></Button>
            </>}
          </div>
        </div>)}</div>}
      </CardContent>
    </Card>
    <Dialog open={!!editor} onOpenChange={(open) => { if (!open && !save.isPending) setEditor(null); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editor?.job ? "Edit schedule" : "Add schedule"}</DialogTitle><DialogDescription>Runs in the selected timezone using the account that last saved the schedule. Pausing stops automatic runs and retention. Run now also works while paused.</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (editor) save.mutate({ job: editor.job, body: draft }); }}>
          <div className="grid gap-1.5"><Label htmlFor="cron-name">Name</Label><Input id="cron-name" maxLength={60} autoFocus disabled={save.isPending} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Daily recovery point" /></div>
          <div className="grid gap-1.5"><Label>Action</Label><Select value={draft.kind} disabled={!!editor?.job || save.isPending} onValueChange={(kind) => setDraft({ ...draft, kind })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="volume.snapshot">Create volume snapshot</SelectItem></SelectContent></Select></div>
          <div className="grid gap-1.5"><Label>Volume</Label><Select value={draft.target_id} disabled={!!volume || !!editor?.job || save.isPending} onValueChange={(target_id) => setDraft({ ...draft, target_id })}><SelectTrigger className="w-full"><SelectValue placeholder="Choose a volume" /></SelectTrigger><SelectContent>{(volumes.data ?? (volume ? [volume] : [])).filter((v) => v.desired_state !== "deleted").map((v) => <SelectItem value={v.id} key={v.id}>{v.name}</SelectItem>)}</SelectContent></Select>{volumes.isError && <p className="text-xs text-destructive">Volumes couldn’t be loaded.<Button type="button" variant="link" size="sm" onClick={() => void volumes.refetch()}>Retry</Button></p>}</div>
          <div className="grid gap-1.5"><Label htmlFor="cron-expression">Cron expression</Label><Input id="cron-expression" className="font-mono" maxLength={100} disabled={save.isPending} value={draft.expression} onChange={(event) => setDraft({ ...draft, expression: event.target.value })} /><p className="text-xs text-muted-foreground">Minute · hour · day · month · weekday</p><div className="flex flex-wrap gap-1">{[["Hourly", "0 * * * *"], ["Daily", "0 0 * * *"], ["Weekly", "0 0 * * 0"]].map(([label, expression]) => <Button key={label} type="button" variant="outline" size="sm" disabled={save.isPending} onClick={() => setDraft({ ...draft, expression })}>{label}</Button>)}</div></div>
          <div className="grid gap-1.5"><Label htmlFor="cron-timezone">Timezone</Label><Input id="cron-timezone" maxLength={100} disabled={save.isPending} value={draft.timezone} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })} placeholder="UTC or Asia/Jakarta" /></div>
          <div className="grid gap-1.5"><Label htmlFor="cron-retention">Snapshots to keep</Label><Input id="cron-retention" type="number" min={0} max={10000} step={1} disabled={save.isPending} value={draft.config.keep_last ?? 0} onChange={(event) => setDraft({ ...draft, config: { ...draft.config, keep_last: Number(event.target.value) } })} /><p className="text-xs text-muted-foreground">0 keeps all. A limit deletes older completed snapshots from this schedule only. Snapshots used by unfinished restores are kept until the restore finishes.</p></div>
          <div className="flex items-center justify-between gap-3"><Label htmlFor="cron-enabled">Enabled</Label><Switch id="cron-enabled" checked={draft.enabled} disabled={save.isPending} onCheckedChange={(enabled) => setDraft({ ...draft, enabled })} /></div>
          {save.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(save.error)}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={save.isPending} onClick={() => setEditor(null)}>Cancel</Button><Button type="submit" disabled={!valid || save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}Save schedule</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={!!remove} onOpenChange={(open) => { if (!open && !deleting.isPending) setRemove(null); }}><DialogContent><DialogHeader><DialogTitle>Delete {remove?.name}?</DialogTitle><DialogDescription>Stops future runs and removes this schedule’s history. Existing snapshots are kept. Work already queued may finish.</DialogDescription></DialogHeader>{deleting.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(deleting.error)}</p>}<DialogFooter><Button variant="outline" disabled={deleting.isPending} onClick={() => setRemove(null)}>Cancel</Button><Button variant="destructive" disabled={deleting.isPending} onClick={() => { if (remove) deleting.mutate(remove); }}>{deleting.isPending && <Loader2 className="animate-spin" />}Delete schedule</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!history} onOpenChange={(open) => { if (!open) setHistory(null); }}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>{history?.name} · Run history</DialogTitle><DialogDescription>Latest 50 runs. Completed history is retained for 30 days. Times below use your browser’s timezone.</DialogDescription></DialogHeader>
      {runs.isPending ? <Skeleton className="h-32" /> : runs.isError ? <div role="alert" className="text-sm">History couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void runs.refetch()}>Retry</Button></div> : <div className="max-h-96 overflow-y-auto divide-y border">{!runs.data?.length ? <p className="p-6 text-sm text-muted-foreground">No runs yet.</p> : runs.data.map((run) => <div key={run.id} className="grid gap-1.5 p-3"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs">{dateLabel(run.started_at)}</span><RunStatus status={run.status} /></div><p className="text-xs text-muted-foreground">Scheduled for {dateLabel(run.scheduled_for)}{run.finished_at ? ` · Finished ${dateLabel(run.finished_at)}` : ""}</p>{run.message && <p className="text-xs text-destructive">{run.message}</p>}</div>)}</div>}
    </DialogContent></Dialog>
  </>;
}
