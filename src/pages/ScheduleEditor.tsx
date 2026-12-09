import { BackupDestination } from "@/components/backup-destination";
import { SelectionCard } from "@/components/selection-card";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, Code2, Coins, HardDrive, History, Infinity, Layers, Loader2, Pause, Play, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { pb, type Volume } from "@/lib/pb";
import { formatStored } from "@/components/volume-meter";
import { cronNextRuns, cronRunsWithin } from "@/lib/cron";
import { exportRunCost, jobPayload, newJobDraft, readTiming, scheduleDate, timingExpression, timingLabel, useRefreshSchedules, useScheduleContext, useScheduleRealtime, useScheduledJob, weekdays, type JobDraft, type ScheduledJob, type TimingMode } from "@/lib/scheduled-jobs";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/pages/Volumes";
import { Money, PageHeader, SectionLabel } from "@/components/console";
import { usePlatformInfo } from "@/components/service-controls";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function ScheduleEditorPage() {
  const { ns, job: id } = useParams({ strict: false }) as { ns: string; job?: string };
  const search = useSearch({ strict: false }) as { volume?: string };
  const { namespace, nsId, members, volumes, writer } = useScheduleContext(ns);
  const job = useScheduledJob(nsId, id);
  useScheduleRealtime(nsId, id);
  if (namespace.isError || members.isError || volumes.isError || id && job.isError) return <div className="grid gap-4 p-6"><p role="alert">The schedule editor couldn’t be loaded.</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void namespace.refetch(); void members.refetch(); void volumes.refetch(); if (id) void job.refetch(); }}>Retry</Button><Button variant="outline" asChild><Link to="/ns/$ns/cron" params={{ ns }}>Back to scheduled jobs</Link></Button></div></div>;
  if (!nsId || members.isPending || volumes.isPending || id && job.isPending) return <div className="grid gap-6 p-6"><Skeleton className="h-20" /><Skeleton className="h-96" /></div>;
  if (!writer) return <div className="grid gap-4 p-6"><p role="alert">Only namespace owners, admins, and developers can create or change schedules.</p><Button className="w-fit" variant="outline" asChild><Link to="/ns/$ns/cron" params={{ ns }}>Back to scheduled jobs</Link></Button></div>;
  if (job.data && !["volume.snapshot", "volume.export"].includes(job.data.kind)) return <div className="grid gap-4 p-6"><p>Editing is not available for this job type.</p><Button className="w-fit" variant="outline" asChild><Link to="/ns/$ns/cron/$job" params={{ ns, job: job.data.id }}>View schedule</Link></Button></div>;
  return <ScheduleForm key={`${nsId}:${id ?? "new"}`} ns={ns} nsId={nsId} volumes={volumes.data ?? []} job={id ? job.data : undefined} initialVolume={volumes.data?.find((v) => v.id === search.volume && v.desired_state !== "deleted")} />;
}

const stepTitles = ["Task", "Schedule", "Retention", "Review"];

function ScheduleStep({ index, open, reached, problems, summaries, onOpen, children }: { index: number; open: number; reached: number; problems: string[]; summaries: string[]; onOpen: (index: number) => void; children: ReactNode }) {
  const isOpen = open === index;
  const done = index < reached && !problems[index];
  const openable = !isOpen && index <= reached && problems.slice(0, index).every((problem) => !problem);
  return <section id={`schedule-step-${index}`} className="flex min-w-0 scroll-mt-20 flex-col gap-5">
    <button type="button" disabled={!openable} aria-expanded={isOpen} aria-controls={`schedule-step-${index}-content`} onClick={() => onOpen(index)} className={cn("flex w-full min-w-0 items-center gap-3 border bg-card px-4 py-3 text-left transition-colors", isOpen && "border-primary/40", openable && "hover:bg-muted/40", !openable && !isOpen && "opacity-60")}>
      <span className={cn("flex size-6 shrink-0 items-center justify-center border", done ? "border-primary bg-primary text-primary-foreground" : isOpen ? "border-primary text-primary" : "text-muted-foreground")} aria-hidden>{done ? <Check className="size-3.5" /> : <span className={cn("size-1.5", isOpen ? "bg-primary" : "bg-muted-foreground/50")} />}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium tracking-tight">{stepTitles[index]}</span>{!isOpen && summaries[index] && index < reached && <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">{summaries[index]}</span>}</span>
      {openable && <span className="shrink-0 text-xs text-muted-foreground">Edit</span>}
    </button>
    {isOpen && <div id={`schedule-step-${index}-content`} className="flex min-w-0 flex-col gap-5">
      {children}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {index < stepTitles.length - 1 && problems[index] && <span className="mr-auto text-sm text-muted-foreground">{problems[index]}</span>}
        {index > 0 && <Button type="button" variant="outline" onClick={() => onOpen(index - 1)}><ArrowLeft />Back</Button>}
        {index < stepTitles.length - 1 && <Button type="button" disabled={!!problems[index]} onClick={() => onOpen(index + 1)}>Next<ArrowRight /></Button>}
      </div>
    </div>}
  </section>;
}

function GuideSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  const Icon = id === "task" ? History : id === "timing" ? Clock3 : id === "retention" ? Layers : Play;
  return <Card id={id} className="min-w-0"><CardHeader><CardTitle className="flex items-center gap-2"><Icon className="size-4 text-primary" />{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent>{children}</CardContent></Card>;
}

function Choice({ group, value, selected, onChange, icon: Icon, title, description, disabled = false }: { group: string; value: string; selected: boolean; onChange: () => void; icon: LucideIcon; title: string; description?: string; disabled?: boolean }) {
  return <SelectionCard
    name={group}
    value={value}
    selected={selected}
    onClick={onChange}
    disabled={disabled}
    icon={<Icon className={cn("size-9", selected ? "text-primary" : "text-muted-foreground")} />}
    label={title}
    description={description}
  />;
}

function ScheduleForm({ ns, nsId, volumes, job, initialVolume }: { ns: string; nsId: string; volumes: Volume[]; job?: ScheduledJob; initialVolume?: Volume }) {
  const navigate = useNavigate();
  const refresh = useRefreshSchedules(nsId);
  const initial = useRef(job ? jobPayload(job) : newJobDraft(initialVolume)).current;
  const [draft, setDraft] = useState<JobDraft>(initial);
  const [timing, setTiming] = useState(() => readTiming(initial.expression));
  const [retention, setRetention] = useState(initial.config.keep_last ? "limited" : "all");
  const [keepCount, setKeepCount] = useState(String(initial.config.keep_last || 7));
  const [nameEdited, setNameEdited] = useState(!!job);
  const expression = timingExpression(timing);
  const timezone = "UTC" as const;
  const keepLast = retention === "all" ? 0 : Number(keepCount);
  const payload: JobDraft = { ...draft, name: draft.name.trim(), expression, timezone, config: { ...draft.config, keep_last: keepLast } };
  const comparableInitial = { ...initial, name: initial.name.trim(), expression: timingExpression(readTiming(initial.expression)), timezone, config: { ...initial.config, keep_last: initial.config.keep_last ?? 0 } };
  const dirty = JSON.stringify(payload) !== JSON.stringify(comparableInitial);
  const didSave = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // Runs are worked out here, with the same parser rules as the backend, which still validates on save.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(timer); }, []);
  const nextRuns = useMemo(() => expression ? cronNextRuns(expression, now, 5) : null, [expression, now]);
  const previewError = !expression ? "" : nextRuns === null ? "Enter a five-field cron expression (minute hour day month weekday)." : !nextRuns.length ? "This expression has no upcoming occurrence within five years." : "";
  const previewValid = !!nextRuns?.length;
  const target = volumes.find((v) => v.id === draft.target_id);
  const info = usePlatformInfo();
  const exportPerMB = info.data?.export_per_mb ?? 0;
  const perExport = exportRunCost(target, exportPerMB);
  const runsPerMonth = useMemo(() => draft.enabled && previewValid ? cronRunsWithin(expression, now, 30) ?? 0 : 0, [draft.enabled, previewValid, expression, now]);
  const sourceValid = !!target && target.desired_state !== "deleted" || !!job && !draft.enabled;
  const retentionValid = retention === "all" || /^\d+$/.test(keepCount) && keepLast >= 1 && keepLast <= 10000;
  const destinationValid = draft.kind !== "volume.export" || !!draft.config.connection;
  const valid = destinationValid && sourceValid && draft.name.trim().length > 0 && draft.name.trim().length <= 60 && retentionValid && !!previewValid;
  const save = useMutation({
    mutationFn: () => pb.send<ScheduledJob>(`/api/namespaces/${nsId}/scheduled-jobs${job ? `/${job.id}` : ""}`, { method: job ? "PUT" : "POST", body: payload }),
    onSuccess: async (result) => { didSave.current = true; await refresh(); toast.success(job ? "Schedule updated" : result.enabled ? "Schedule created" : "Schedule saved paused"); if (mounted.current) void navigate({ to: "/ns/$ns/cron/$job", params: { ns, job: result.id } }); },
  });
  useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (didSave.current || current.pathname === next.pathname && JSON.stringify(current.search) === JSON.stringify(next.search)) return false;
      if (!dirty && !save.isPending) return false;
      return !window.confirm(save.isPending ? "Saving is still in progress. Leave this page?" : "Discard your unsaved schedule changes?");
    },
    enableBeforeUnload: (dirty || save.isPending) && !didSave.current,
  });
  const chooseKind = (kind: string) => setDraft({ ...draft, kind, ...(!nameEdited ? { name: target ? `${target.name} ${kind === "volume.export" ? "backups" : "snapshots"}`.slice(0, 60) : "" } : {}) });
  const back = () => job ? void navigate({ to: "/ns/$ns/cron/$job", params: { ns, job: job.id } }) : void navigate({ to: "/ns/$ns/cron", params: { ns } });
  const setMode = (mode: TimingMode) => setTiming({ ...timing, mode, custom: timing.mode === "custom" ? timing.custom : expression });
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(job ? stepTitles.length - 1 : 0);
  const goTo = (next: number) => {
    setStep(next);
    setReached((previous) => Math.max(previous, next));
    requestAnimationFrame(() => document.getElementById(`schedule-step-${next}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const problems = [
    !job && !sourceValid ? "Select an available volume." : !destinationValid ? "Connect and select a storage account." : "",
    !previewValid ? previewError || "Enter a valid schedule." : "",
    !retentionValid ? "Enter a retention count between 1 and 10000." : "",
    !draft.name.trim() ? "Enter a schedule name." : !sourceValid ? "Save paused while the volume is unavailable." : "",
  ];
  const summaries = [
    target?.name ?? "Volume unavailable",
    `${timingLabel(timing)} · ${timezone}`,
    retention === "all" ? "Keep all snapshots" : `Keep latest ${keepLast}`,
    `${draft.name.trim()} · ${draft.enabled ? "Enabled" : "Paused"}`,
  ];
  const stepProps = { open: step, reached, problems, summaries, onOpen: goTo };

  const submitText = job ? "Save changes" : draft.enabled ? "Create schedule" : "Save paused schedule";
  return <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
    <Button variant="ghost" size="sm" className="w-fit -ml-2" disabled={save.isPending} onClick={back}><ArrowLeft />{job ? "Back to schedule" : "Scheduled jobs"}</Button>
    <PageHeader title={job ? "Edit schedule" : "Create a schedule"} description="Configure a recurring task, schedule, and retention policy." />
    <form onSubmit={(event) => { event.preventDefault(); if (step < stepTitles.length - 1) { if (!problems[step]) goTo(step + 1); } else if (valid && !save.isPending) save.mutate(); }}>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-5 disabled:opacity-70">
          <ScheduleStep index={0} {...stepProps}>
          <GuideSection id="task" title="Action" description="Choose a recovery task and its source volume.">
            <div className="mb-5 grid gap-3 sm:grid-cols-2"><Choice group="task" value="volume.snapshot" selected={draft.kind === "volume.snapshot"} disabled={!!job} onChange={() => chooseKind("volume.snapshot")} icon={History} title="Volume snapshot" description="Keep recovery points on the volume's runner." /><Choice group="task" value="volume.export" selected={draft.kind === "volume.export"} disabled={!!job} onChange={() => chooseKind("volume.export")} icon={HardDrive} title="Volume export" description="Back up to an external storage account." /></div>
            {job ? <div className="space-y-2"><SectionLabel>Volume</SectionLabel><p className="flex items-center gap-2 font-mono text-sm"><HardDrive className="size-4 text-muted-foreground" />{target?.name ?? "Volume unavailable"}</p><p className="text-xs text-muted-foreground">To use a different volume, create another schedule.</p>{(!target || target.desired_state === "deleted") && <p className="text-xs text-warning">Volume unavailable. Save paused or create a schedule for another volume.</p>}</div> : <div className="grid gap-2"><Label htmlFor="schedule-volume">Volume</Label><Select value={draft.target_id} onValueChange={(target_id) => { const selected = volumes.find((v) => v.id === target_id); setDraft({ ...draft, target_id, ...(!nameEdited ? { name: selected ? `${selected.name} ${draft.kind === "volume.export" ? "backups" : "snapshots"}`.slice(0, 60) : "" } : {}) }); }}><SelectTrigger id="schedule-volume" className="w-full"><SelectValue placeholder="Choose a volume" /></SelectTrigger><SelectContent>{volumes.filter((v) => v.desired_state !== "deleted").map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent></Select>{!volumes.some((v) => v.desired_state !== "deleted") ? <p className="text-sm text-muted-foreground">Create a volume before adding a recovery schedule. <Link to="/ns/$ns/storage" params={{ ns }} className="text-primary underline underline-offset-4">Go to storage</Link></p> : null}</div>}
            {draft.kind === "volume.export" && <BackupDestination namespace={nsId} namespaceSlug={ns} value={draft.config.connection ?? ""} onChange={(connection) => setDraft((old) => ({ ...old, config: { ...old.config, connection } }))} />}
          </GuideSection>
          </ScheduleStep>
          <ScheduleStep index={1} {...stepProps}>
          <GuideSection id="timing" title="Frequency" description="All times are UTC.">
            <div role="radiogroup" aria-label="Frequency" className="grid gap-3 sm:grid-cols-2">
              <Choice group="frequency" value="hourly" selected={timing.mode === "hourly"} onChange={() => setMode("hourly")} icon={Clock3} title="Hourly" />
              <Choice group="frequency" value="daily" selected={timing.mode === "daily"} onChange={() => setMode("daily")} icon={CalendarDays} title="Daily" />
              <Choice group="frequency" value="weekly" selected={timing.mode === "weekly"} onChange={() => setMode("weekly")} icon={History} title="Weekly" />
              <Choice group="frequency" value="custom" selected={timing.mode === "custom"} onChange={() => setMode("custom")} icon={Code2} title="Custom cron" />
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {timing.mode === "hourly" && <div className="grid gap-2"><Label htmlFor="schedule-minute">Minute past the hour</Label><Input id="schedule-minute" type="number" min={0} max={59} step={1} value={timing.minute} onChange={(event) => setTiming({ ...timing, minute: Number(event.target.value) })} /><p className="text-xs text-muted-foreground">0–59 minutes past each hour.</p></div>}
              {timing.mode === "weekly" && <div className="grid gap-2"><Label htmlFor="schedule-weekday">Day of the week</Label><Select value={String(timing.weekday)} onValueChange={(weekday) => setTiming({ ...timing, weekday: Number(weekday) })}><SelectTrigger id="schedule-weekday" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{weekdays.map((day, index) => <SelectItem key={day} value={String(index)}>{day}</SelectItem>)}</SelectContent></Select></div>}
              {(timing.mode === "daily" || timing.mode === "weekly") && <div className="grid gap-2"><Label htmlFor="schedule-time">Time (UTC)</Label><Input id="schedule-time" type="time" value={`${String(timing.hour).padStart(2, "0")}:${String(timing.minute).padStart(2, "0")}`} onChange={(event) => { if (event.target.value) { const [hour, minute] = event.target.value.split(":").map(Number); setTiming({ ...timing, hour, minute }); } }} /></div>}
              {timing.mode === "custom" && <div className="grid gap-2 sm:col-span-2"><Label htmlFor="schedule-expression">Cron expression</Label><Input id="schedule-expression" className="font-mono" maxLength={100} value={timing.custom} onChange={(event) => setTiming({ ...timing, custom: event.target.value })} placeholder="0 */6 * * *" aria-describedby="cron-help" /><p id="cron-help" className="text-xs text-muted-foreground">Minute · hour · day of month · month · weekday</p><div className="flex flex-wrap gap-2">{[["Every 6 hours", "0 */6 * * *"], ["Weekdays at 09:00", "0 9 * * 1-5"]].map(([label, custom]) => <Button key={custom} type="button" variant="outline" size="sm" onClick={() => setTiming({ ...timing, custom })}>{label}</Button>)}</div></div>}
            </div>
          </GuideSection>
          </ScheduleStep>
          <ScheduleStep index={2} {...stepProps}>
          <GuideSection id="retention" title={draft.kind === "volume.export" ? "Backup retention" : "Snapshot retention"} description={draft.kind === "volume.export" ? "Retain completed exports in the selected destination." : "Choose which scheduled snapshots to retain."}>
            <div role="radiogroup" aria-label="Recovery point retention" className="grid gap-3 sm:grid-cols-2"><Choice group="retention" value="all" selected={retention === "all"} onChange={() => setRetention("all")} icon={Infinity} title="Keep all" description={draft.kind === "volume.export" ? "Remove exports from the destination yourself." : "Delete snapshots manually."} /><Choice group="retention" value="limited" selected={retention === "limited"} onChange={() => setRetention("limited")} icon={Layers} title="Keep latest" description={draft.kind === "volume.export" ? "Delete older exports from this schedule after a successful backup." : "Remove older snapshots automatically."} /></div>
            {retention === "limited" && <div className="mt-5 grid gap-2"><Label htmlFor="schedule-keep">Recovery points to keep</Label><Input id="schedule-keep" className="max-w-40" type="number" min={1} max={10000} step={1} value={keepCount} onChange={(event) => setKeepCount(event.target.value)} /><p className="text-xs leading-relaxed text-muted-foreground">{draft.kind === "volume.export" ? "Only completed exports created by this schedule in the selected destination are removed." : "Only completed snapshots from this schedule are removed. Snapshots used by unfinished restores are retained."}</p>{!retentionValid && <p role="alert" className="text-xs text-destructive">Choose a number between 1 and 10000.</p>}</div>}
            <p className="mt-5 border-l-2 border-primary/30 pl-3 text-xs leading-relaxed text-muted-foreground">{draft.kind === "volume.export" ? "A temporary local snapshot is held during upload. Each export is billed by the volume data it copies, and needs a positive balance to start. Export storage uses your destination’s quota." : "Snapshot storage counts toward namespace capacity."}</p>
          </GuideSection>
          </ScheduleStep>
          <ScheduleStep index={3} {...stepProps}>
          <GuideSection id="review" title="Name & status" description="Set the schedule name and initial status.">
            <div className="mb-5 grid gap-2"><Label htmlFor="schedule-name">Schedule name</Label><Input id="schedule-name" maxLength={60} value={draft.name} onChange={(event) => { setNameEdited(true); setDraft({ ...draft, name: event.target.value }); }} placeholder="Daily data snapshots" /></div>
            <div role="radiogroup" aria-label="Activation" className="grid gap-3 sm:grid-cols-2"><Choice group="activation" value="enabled" selected={draft.enabled} onChange={() => setDraft({ ...draft, enabled: true })} disabled={!!job && (!target || target.desired_state === "deleted")} icon={Play} title="Enabled" description="Run on schedule." /><Choice group="activation" value="paused" selected={!draft.enabled} onChange={() => setDraft({ ...draft, enabled: false })} icon={Pause} title="Paused" description="No automatic runs or retention." /></div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Runs use the account that last saved the schedule.</p>
          </GuideSection>
          </ScheduleStep>
        </fieldset>
        {step === 1 || step === stepTitles.length - 1 ? <aside className="grid min-w-0 gap-4 lg:sticky lg:top-20 lg:self-start" aria-label="Schedule preview">
          {step === stepTitles.length - 1 && <div className="border border-primary/30 bg-primary/5 p-5">
            <SectionLabel>Summary</SectionLabel>
            <dl className="mt-4 grid gap-3 text-xs">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Action</dt><dd>{draft.kind === "volume.export" ? "Volume export" : "Volume snapshot"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Volume</dt><dd className="min-w-0 break-all font-mono text-right">{target?.name ?? "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Schedule</dt><dd className="text-right">{timingLabel(timing)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Timezone</dt><dd className="font-mono">{timezone || "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Retention</dt><dd>{retention === "all" ? "Keep all" : retentionValid ? `Latest ${keepLast}` : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Status</dt><dd>{draft.enabled ? "Enabled" : "Paused"}</dd></div>
              {target && draft.kind !== "volume.export" && <div className="flex justify-between gap-4 border-t border-primary/15 pt-3"><dt className="text-muted-foreground">Snapshot storage</dt><dd className="font-mono">{formatStored(target.snapshot_used_bytes ?? 0)}</dd></div>}
            </dl>
          </div>}
          <div className="border bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-medium"><Clock3 className="size-4 text-primary" />{draft.enabled ? "Upcoming runs" : "Upcoming runs (paused)"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{timezone || "Select a timezone"}</p>
            {previewError ? <p role="alert" className="mt-4 text-xs leading-relaxed text-destructive">{previewError}</p> : previewValid ? <ol className="mt-5 grid gap-0">{nextRuns!.map((run) => run.toISOString()).map((date, index) => <li key={date} className="relative flex gap-3 pb-4 last:pb-0"><span className="relative flex w-5 shrink-0 justify-center" aria-hidden>{index < 4 && <span className="absolute top-3 bottom-[-1rem] w-px bg-border" />}<span className={cn("relative mt-1.5 size-2", index === 0 ? "bg-primary" : "border border-primary/40 bg-card")} /></span><div><p className="text-xs leading-relaxed">{scheduleDate(date)}</p>{index === 0 && <span className="text-[10px] uppercase tracking-wider text-primary">Next</span>}</div></li>)}</ol> : <p className="mt-4 text-xs text-muted-foreground">Enter a valid schedule.</p>}
          </div>
          {draft.kind === "volume.export" && <div className="border bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-medium"><Coins className="size-4 text-primary" />Export cost</h2>
            <p className="mt-1 text-xs text-muted-foreground">Estimated at the volume’s current size</p>
            {!target ? <p className="mt-4 text-xs text-muted-foreground">Choose a volume to see its cost.</p> : exportPerMB <= 0 ? <p className="mt-4 text-xs text-muted-foreground">Exports are free.</p> : <dl className="mt-4 grid gap-3 text-xs">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Data per export</dt><dd className="font-mono">{formatStored(target.logical_bytes || target.live_used_bytes || 0)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Per export</dt><dd><Money amount={perExport} /></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Runs in the next 30 days</dt><dd className="font-mono">{runsPerMonth}</dd></div>
              <div className="flex justify-between gap-4 border-t pt-3"><dt className="text-muted-foreground">Per month</dt><dd><Money amount={perExport * runsPerMonth} className="text-sm" /></dd></div>
            </dl>}
            {target && exportPerMB > 0 && !draft.enabled && <p className="mt-3 text-xs text-muted-foreground">Paused schedules don’t run. Manual runs are billed when they run.</p>}
          </div>}
          {step === stepTitles.length - 1 && <div className="grid gap-3">
            {save.isError && <p role="alert" className="border border-destructive/30 p-3 text-sm text-destructive">{errorMessage(save.error)}</p>}
            {!sourceValid && <p className="text-xs text-muted-foreground">{job ? "Save paused while the volume is unavailable." : "Select an available volume."}</p>}
            {!draft.name.trim() && <p className="text-xs text-muted-foreground">Enter a schedule name.</p>}
            <Button type="submit" size="lg" className="w-full" disabled={!valid || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : draft.enabled ? <Play /> : <Pause />}{submitText}{!save.isPending && <ArrowRight className="ml-auto" />}</Button>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={back}>Cancel</Button>
          </div>}
        </aside> : <div className="hidden lg:block" aria-hidden />}
      </div>
    </form>
  </div>;
}
