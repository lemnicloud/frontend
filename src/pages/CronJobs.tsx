import { DocsLink } from "@/components/docs-link";
import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, ChevronRight, Clock3, History, Loader2, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Volume } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { formatStored } from "@/components/volume-meter";
import { cn } from "@/lib/utils";
import { jobPayload, readTiming, scheduleDate, timingLabel, useJobRuns, useRefreshSchedules, useScheduleContext, useScheduleRealtime, useScheduledJob, useScheduledJobs, type JobRun, type ScheduledJob } from "@/lib/scheduled-jobs";
import { errorMessage } from "@/pages/Volumes";
import { EmptyPanel, PageHeader, SectionLabel } from "@/components/console";
import { listFrame, listHeader } from "@/components/list";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

export function RunStatus({ status }: { status: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 text-xs capitalize", status === "failed" ? "text-destructive" : status === "succeeded" ? "text-success" : "text-muted-foreground")}>{status === "running" && <Loader2 className="size-3 animate-spin" />}{status || "Not run yet"}</span>;
}
export function CronJobsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/cron" });
  const { writer } = useScheduleContext(ns);
  return <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6"><PageHeader title="Scheduled jobs" description="Tasks that run automatically on a schedule." docs="scheduled-jobs/" docsTopic="Scheduled jobs">{writer && <Button size="sm" asChild><Link to="/ns/$ns/cron/new" params={{ ns }} search={{}}><Plus />Create a schedule</Link></Button>}</PageHeader><ScheduledJobsPanel ns={ns} /></div>;
}
export function ScheduledJobsPanel({ ns, volume }: { ns: string; volume?: Volume }) {
  const { namespace, nsId, volumes, writer } = useScheduleContext(ns);
  const jobs = useScheduledJobs(nsId);
  useScheduleRealtime(nsId);
  const items = (jobs.data ?? []).filter((job) => !volume || (job.kind === "volume.snapshot" && job.target_id === volume.id));
  const createLink = <Button size="sm" asChild><Link to="/ns/$ns/cron/new" params={{ ns }} search={{ volume: volume?.id }}><Plus />Create a schedule</Link></Button>;
  if (namespace.isError || jobs.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Schedules couldn’t be loaded.<Button size="sm" variant="outline" onClick={() => { void namespace.refetch(); void jobs.refetch(); }}>Retry</Button></div>;
  if (!nsId || jobs.isPending) return <Skeleton className="h-40" />;
  const content = <div className="min-w-0">
      {!items.length ? <EmptyPanel icon={History} title="No schedules" description={<>Create a schedule for volume snapshots or off-host backups.</>} className="py-10">{writer && volume && volume.desired_state !== "deleted" && createLink}</EmptyPanel> : <div className={listFrame}>
        <div aria-hidden className={cn("hidden items-center gap-4 xl:grid", listHeader, scheduleColumns(writer))}>
          <span>Job</span><span>Schedule</span><span>Next run</span><span>Last run</span>{writer && <span>Actions</span>}<span className="size-4" />
        </div>
        <div className="divide-y">{items.map((job) => <ScheduledJobRow key={job.id} ns={ns} nsId={nsId} job={job} target={volumes.data?.find((v) => v.id === job.target_id)} volumesLoading={volumes.isPending} writer={writer} />)}</div>
      </div>}

  </div>;
  if (!volume) return content;
  return <Card className="min-w-0">
    <CardHeader>
      <CardTitle className="flex items-center gap-2"><Clock3 className="size-4 shrink-0" />Automatic snapshots<DocsLink path="snapshots/#schedule-automatic-snapshots" topic="Automatic snapshots" /></CardTitle>
      <CardDescription>Configure snapshot schedules and retention.</CardDescription>
      {writer && volume.desired_state !== "deleted" && items.length > 0 && <CardAction>{createLink}</CardAction>}
    </CardHeader>
    <CardContent>{content}</CardContent>
  </Card>;
}

function scheduleColumns(actions: boolean) {
  return actions
    ? "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_8rem_14rem_1rem]"
    : "xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_8rem_1rem]";
}

function ScheduledJobRow({ ns, nsId, job, target, volumesLoading, writer }: { ns: string; nsId: string; job: ScheduledJob; target?: Volume; volumesLoading: boolean; writer: boolean }) {
  const targetLabel = ["volume.snapshot", "volume.export"].includes(job.kind) ? `${job.kind === "volume.export" ? "Volume export" : "Snapshot"} · ${target?.name ?? (volumesLoading ? "Loading volume…" : "Volume unavailable")}` : job.kind;
  return <div className={cn("group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-4 transition-colors hover:bg-muted/20 sm:px-5", scheduleColumns(writer))}>
    <div className="flex min-w-0 items-center gap-3">
      <IconTile icon={Clock3} />
      <div className="min-w-0">
        <h3 className="truncate font-mono text-sm font-medium" title={job.name}><Link to="/ns/$ns/cron/$job" params={{ ns, job: job.id }} className="group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{job.name}</Link></h3>
        <div className="mt-1 flex min-w-0 items-center gap-3 text-xs text-muted-foreground"><span className="inline-flex shrink-0 items-center gap-1.5"><span className={cn("size-2", job.enabled ? "bg-success" : "bg-muted-foreground")} aria-hidden />{job.enabled ? "Enabled" : "Paused"}</span><span className="truncate" title={targetLabel}>{targetLabel}</span></div>
      </div>
    </div>
    <div className="col-start-1 min-w-0 text-xs xl:col-auto"><p><span className="mr-2 text-muted-foreground xl:sr-only">Schedule</span>{timingLabel(readTiming(job.expression))}</p><p className="mt-1 text-muted-foreground">UTC · {job.config.keep_last ? `Keep latest ${job.config.keep_last}` : (job.kind === "volume.export" ? "Keep all exports" : "Keep all snapshots")}</p></div>
    <div className="col-start-1 min-w-0 text-xs xl:col-auto"><span className="mr-2 text-muted-foreground xl:sr-only">Next run</span>{job.enabled ? scheduleDate(job.next_run) : "Paused"}</div>
    <div className="col-start-1 min-w-0 xl:col-auto"><span className="mr-2 text-xs text-muted-foreground xl:sr-only">Last run</span><RunStatus status={job.last_status} />{job.last_run && <p className="mt-1 text-xs text-muted-foreground" title={scheduleDate(job.last_run)}>{timeAgo(job.last_run)}</p>}</div>
    {writer && <div className="relative z-10 col-start-1 flex flex-wrap items-center gap-1 xl:col-auto"><ScheduleControls ns={ns} nsId={nsId} job={job} /></div>}
    <ChevronRight aria-hidden className="col-start-2 row-start-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground xl:col-auto xl:row-auto" />
    {job.last_error && <p className="col-span-full break-words text-xs text-destructive">{job.last_error}</p>}
    {job.maintenance_error && <p className="col-span-full break-words text-xs text-warning">{job.maintenance_error}</p>}
  </div>;
}

function ScheduleControls({ ns, nsId, job, onDeleted }: { ns: string; nsId: string; job: ScheduledJob; onDeleted?: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = useRefreshSchedules(nsId);
  const pause = useMutation({ mutationFn: () => pb.send<ScheduledJob>(`/api/namespaces/${nsId}/scheduled-jobs/${job.id}`, { method: "PUT", body: { ...jobPayload(job), enabled: !job.enabled } }), onSuccess: async () => { await refresh(); toast.success(job.enabled ? "Schedule paused" : "Schedule resumed"); }, onError: (error) => toast.error(errorMessage(error)) });
  const run = useMutation({ mutationFn: () => pb.send<JobRun>(`/api/namespaces/${nsId}/scheduled-jobs/${job.id}/run`, { method: "POST" }), onSuccess: async (result) => { await refresh(); if (result.status === "failed" || result.status === "skipped") toast.error(result.message); else toast.success("Job started"); }, onError: (error) => toast.error(errorMessage(error)) });
  const remove = useMutation({ mutationFn: () => pb.send<void>(`/api/namespaces/${nsId}/scheduled-jobs/${job.id}`, { method: "DELETE" }), onSuccess: async () => { setConfirmDelete(false); onDeleted?.(); await refresh(); toast.success("Schedule deleted"); } });
  const busy = pause.isPending || run.isPending || remove.isPending;
  return <>
    <Button variant="ghost" size="sm" disabled={busy} onClick={() => run.mutate()}>{run.isPending ? <Loader2 className="animate-spin" /> : <Play />}Run now</Button>
    <Button variant="ghost" size="icon" aria-label={`${job.enabled ? "Pause" : "Resume"} ${job.name}`} disabled={busy} onClick={() => pause.mutate()}>{job.enabled ? <Pause /> : <Play />}</Button>
    <Button variant="ghost" size="icon" aria-label={`Edit ${job.name}`} asChild><Link to="/ns/$ns/cron/$job/edit" params={{ ns, job: job.id }}><Pencil /></Link></Button>
    <Button variant="ghost" size="icon" aria-label={`Delete ${job.name}`} disabled={busy} onClick={() => { remove.reset(); setConfirmDelete(true); }}><Trash2 /></Button>
    <Dialog open={confirmDelete} onOpenChange={(open) => { if (!remove.isPending) setConfirmDelete(open); }}><DialogContent><DialogHeader><DialogTitle>Delete {job.name}?</DialogTitle><DialogDescription>Stops future runs and removes this schedule’s history. Existing snapshots and exported files are kept. Work already queued may finish.</DialogDescription></DialogHeader>{remove.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(remove.error)}</p>}<DialogFooter><Button variant="outline" disabled={remove.isPending} onClick={() => setConfirmDelete(false)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending && <Loader2 className="animate-spin" />}Delete schedule</Button></DialogFooter></DialogContent></Dialog>
  </>;
}

export function ScheduledJobPage() {
  const { ns, job: id } = useParams({ from: "/shell/ns/$ns/cron/$job" });
  const { namespace, nsId, volumes, writer } = useScheduleContext(ns);
  const job = useScheduledJob(nsId, id);
  const runs = useJobRuns(nsId, id);
  useScheduleRealtime(nsId, id);
  const navigate = useNavigate();
  if (namespace.isError || job.isError) return <div className="grid gap-4 p-6"><p role="alert">This schedule couldn’t be loaded.</p><div className="flex gap-2"><Button variant="outline" onClick={() => { void namespace.refetch(); void job.refetch(); }}>Retry</Button><Button variant="outline" asChild><Link to="/ns/$ns/cron" params={{ ns }}>Back to scheduled jobs</Link></Button></div></div>;
  if (!job.data) return <div className="p-6"><Skeleton className="h-64" /></div>;
  const data = job.data;
  const target = volumes.data?.find((v) => v.id === data.target_id);
  return <div className="flex min-w-0 w-full flex-col gap-7 p-4 sm:p-6">
    <Button variant="ghost" size="sm" className="w-fit -ml-2" asChild><Link to="/ns/$ns/cron" params={{ ns }}><ArrowLeft />Scheduled jobs</Link></Button>
    <PageHeader title={data.name} description={<>{timingLabel(readTiming(data.expression))} · {data.timezone}</>}>{writer && nsId && <div className="flex flex-wrap items-center gap-1"><ScheduleControls ns={ns} nsId={nsId} job={data} onDeleted={() => void navigate({ to: "/ns/$ns/cron", params: { ns } })} /></div>}</PageHeader>
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-2 border bg-card p-5"><SectionLabel>Status</SectionLabel><p className="flex items-center gap-2"><span className={cn("size-2", data.enabled ? "bg-success" : "bg-muted-foreground")} />{data.enabled ? "Schedule enabled" : "Schedule paused"}</p><RunStatus status={data.last_status} /></div>
      <div className="space-y-2 border bg-card p-5"><SectionLabel>Next automatic run</SectionLabel><p className="font-mono text-sm">{data.enabled ? scheduleDate(data.next_run) : "Paused"}</p><p className="text-xs text-muted-foreground">{data.timezone}</p></div>
      <div className="space-y-2 border bg-card p-5"><SectionLabel>Recovery points</SectionLabel><p>{data.config.keep_last ? `Keep the latest ${data.config.keep_last}` : data.kind === "volume.export" ? "Keep all exports" : "Keep all snapshots"}</p><p className="text-xs text-muted-foreground">{data.config.keep_last ? "Only recovery points from this schedule are removed." : "Remove recovery points whenever you choose."}</p></div>
    </div>
    {(data.last_error || data.maintenance_error) && <div role="status" className="grid gap-2 border p-4 text-sm">{data.last_error && <p className="text-destructive">{data.last_error}</p>}{data.maintenance_error && <p className="text-warning">{data.maintenance_error}</p>}</div>}
    <div className="flex flex-wrap items-center justify-between gap-4 border bg-card p-5"><div className="flex items-center gap-3"><IconTile icon={History} /><div><p className="text-sm font-medium">{target?.name ?? "Volume unavailable"}</p><p className="text-xs text-muted-foreground">{data.kind === "volume.snapshot" ? "Create volume snapshot" : data.kind === "volume.export" ? "Volume export" : data.kind}</p></div></div>{target && <Button variant="outline" size="sm" asChild><Link to="/ns/$ns/storage/$volume/snapshots" params={{ ns, volume: target.name }}>View snapshots<ArrowUpRight /></Link></Button>}</div>
    <section id="history" className="min-w-0 space-y-3"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-medium">Run history</h2><p className="text-xs text-muted-foreground">Latest 50 runs · 30 days · UTC</p></div>
      {runs.isPending ? <Skeleton className="h-40" /> : runs.isError ? <div role="alert" className="flex items-center justify-between border p-4 text-sm">History couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void runs.refetch()}>Retry</Button></div> : !runs.data?.length ? <EmptyPanel icon={Clock3} title="No runs yet" description={data.enabled ? "Runs appear here after execution." : "Resume the schedule or select Run now."} className="py-12" /> : <div className="min-w-0 overflow-x-auto border"><table className="w-full text-left text-sm"><thead className="border-b bg-muted/30 text-xs text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Started</th><th className="px-4 py-3 font-medium">Scheduled for</th><th className="px-4 py-3 font-medium">Result</th><th className="px-4 py-3 font-medium">Finished</th></tr></thead><tbody>{runs.data.map((run) => <tr key={run.id} className="border-b last:border-0"><td className="whitespace-nowrap px-4 py-3 text-xs">{scheduleDate(run.started_at)}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{scheduleDate(run.scheduled_for)}</td><td className="min-w-48 px-4 py-3"><RunStatus status={run.status} />{run.message && <p className="mt-1 text-xs text-muted-foreground">{run.message}</p>}{run.backup?.file_url && <a className="mt-1 block text-xs underline" href={run.backup.file_url} target="_blank" rel="noreferrer">Open export · {run.backup.filename}</a>}{!!run.backup?.archived_bytes && <p className="mt-1 text-xs text-muted-foreground">Data exported · {formatStored(run.backup.archived_bytes)}</p>}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{scheduleDate(run.finished_at)}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
