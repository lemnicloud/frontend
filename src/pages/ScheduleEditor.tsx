import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, Code2, Globe2, HardDrive, History, Infinity, Layers, Loader2, Pause, Play, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { pb, type Volume } from "@/lib/pb";
import { formatStored } from "@/components/volume-meter";
import { jobPayload, newJobDraft, readTiming, scheduleDate, timingExpression, timingLabel, useRefreshSchedules, useScheduleContext, useScheduledJob, weekdays, type JobDraft, type ScheduledJob, type TimingMode } from "@/lib/scheduled-jobs";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/pages/Volumes";
import { PageHeader, SectionLabel } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type Preview = { next_runs: string[]; timezone: string };

export function ScheduleEditorPage() {
  const { ns, job: id } = useParams({ strict: false }) as { ns: string; job?: string };
  const search = useSearch({ strict: false }) as { volume?: string };
  const { namespace, nsId, members, volumes, writer } = useScheduleContext(ns);
  const job = useScheduledJob(nsId, id);
  if (namespace.isError || members.isError || volumes.isError || id && job.isError) return <div className="grid gap-4 p-6"><p role="alert">The schedule editor couldn’t be loaded.</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void namespace.refetch(); void members.refetch(); void volumes.refetch(); if (id) void job.refetch(); }}>Retry</Button><Button variant="outline" asChild><Link to="/ns/$ns/cron" params={{ ns }}>Back to scheduled jobs</Link></Button></div></div>;
  if (!nsId || members.isPending || volumes.isPending || id && job.isPending) return <div className="grid gap-6 p-6"><Skeleton className="h-20" /><Skeleton className="h-96" /></div>;
  if (!writer) return <div className="grid gap-4 p-6"><p role="alert">Only namespace owners, admins, and developers can create or change schedules.</p><Button className="w-fit" variant="outline" asChild><Link to="/ns/$ns/cron" params={{ ns }}>Back to scheduled jobs</Link></Button></div>;
  if (job.data && job.data.kind !== "volume.snapshot") return <div className="grid gap-4 p-6"><p>This job type does not have a guided editor yet.</p><Button className="w-fit" variant="outline" asChild><Link to="/ns/$ns/cron/$job" params={{ ns, job: job.data.id }}>View schedule</Link></Button></div>;
  return <ScheduleForm key={`${nsId}:${id ?? "new"}`} ns={ns} nsId={nsId} volumes={volumes.data ?? []} job={id ? job.data : undefined} initialVolume={volumes.data?.find((v) => v.id === search.volume && v.desired_state !== "deleted")} />;
}

function GuideSection({ number, id, title, description, children }: { number: string; id: string; title: string; description: string; children: ReactNode }) {
  return <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-36 border bg-card p-5 sm:p-7">
    <div className="mb-6 flex gap-4"><span className="flex size-8 shrink-0 items-center justify-center border border-primary/25 bg-primary/5 font-mono text-xs text-primary">{number}</span><div><h2 id={`${id}-heading`} className="text-base font-medium">{title}</h2><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p></div></div>
    {children}
  </section>;
}

function Choice({ group, value, selected, onChange, icon: Icon, title, description, disabled = false }: { group: string; value: string; selected: boolean; onChange: () => void; icon: LucideIcon; title: string; description: string; disabled?: boolean }) {
  return <label className={cn("relative flex cursor-pointer gap-3 border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring", selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40", disabled && "cursor-not-allowed opacity-50")}>
    <input type="radio" name={group} value={value} checked={selected} onChange={onChange} disabled={disabled} className="sr-only" />
    <Icon className={cn("mt-0.5 size-4 shrink-0", selected ? "text-primary" : "text-muted-foreground")} />
    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{description}</span></span>
    <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border", selected && "border-primary bg-primary text-primary-foreground")} aria-hidden>{selected && <Check className="size-3" />}</span>
  </label>;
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
  const timezone = draft.timezone.trim();
  const keepLast = retention === "all" ? 0 : Number(keepCount);
  const payload: JobDraft = { ...draft, name: draft.name.trim(), expression, timezone, config: { ...draft.config, keep_last: keepLast } };
  const comparableInitial = { ...initial, name: initial.name.trim(), expression: timingExpression(readTiming(initial.expression)), timezone: initial.timezone.trim(), config: { ...initial.config, keep_last: initial.config.keep_last ?? 0 } };
  const dirty = JSON.stringify(payload) !== JSON.stringify(comparableInitial);
  const didSave = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [previewSpec, setPreviewSpec] = useState({ expression, timezone });
  useEffect(() => { const timer = window.setTimeout(() => setPreviewSpec({ expression, timezone }), 450); return () => window.clearTimeout(timer); }, [expression, timezone]);
  const preview = useQuery({
    queryKey: ["scheduled-job-preview", nsId, previewSpec.expression, previewSpec.timezone],
    enabled: !!previewSpec.expression && !!previewSpec.timezone,
    queryFn: ({ signal }) => pb.send<Preview>(`/api/namespaces/${nsId}/scheduled-jobs/preview`, { method: "POST", body: previewSpec, signal }),
    retry: false,
    refetchInterval: 60_000,
  });
  const previewChanging = previewSpec.expression !== expression || previewSpec.timezone !== timezone || preview.isFetching;
  const previewValid = !previewChanging && preview.isSuccess && !!preview.data?.next_runs.length;
  const target = volumes.find((v) => v.id === draft.target_id);
  const sourceValid = !!target && target.desired_state !== "deleted" || !!job && !draft.enabled;
  const retentionValid = retention === "all" || /^\d+$/.test(keepCount) && keepLast >= 1 && keepLast <= 10000;
  const valid = sourceValid && draft.name.trim().length > 0 && draft.name.trim().length <= 60 && retentionValid && !!previewValid;
  const save = useMutation({
    mutationFn: () => pb.send<ScheduledJob>(`/api/namespaces/${nsId}/scheduled-jobs${job ? `/${job.id}` : ""}`, { method: job ? "PUT" : "POST", body: payload }),
    onSuccess: async (result) => { didSave.current = true; await refresh(); toast.success(job ? "Schedule updated" : result.enabled ? "Your schedule is ready" : "Schedule saved paused"); if (mounted.current) void navigate({ to: "/ns/$ns/cron/$job", params: { ns, job: result.id } }); },
  });
  useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (didSave.current || current.pathname === next.pathname && JSON.stringify(current.search) === JSON.stringify(next.search)) return false;
      if (!dirty && !save.isPending) return false;
      return !window.confirm(save.isPending ? "Saving is still in progress. Leave this page?" : "Discard your unsaved schedule changes?");
    },
    enableBeforeUnload: (dirty || save.isPending) && !didSave.current,
  });
  const back = () => job ? void navigate({ to: "/ns/$ns/cron/$job", params: { ns, job: job.id } }) : void navigate({ to: "/ns/$ns/cron", params: { ns } });
  const setMode = (mode: TimingMode) => setTiming({ ...timing, mode, custom: timing.mode === "custom" ? timing.custom : expression });
  const steps = [{ id: "task", label: "Task", complete: !!target }, { id: "timing", label: "Timing", complete: !!previewValid }, { id: "retention", label: "Retention", complete: retentionValid }, { id: "review", label: "Review", complete: !!draft.name.trim() }];
  const submitText = job ? "Save changes" : draft.enabled ? "Create schedule" : "Save paused schedule";
  return <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
    <Button variant="ghost" size="sm" className="w-fit -ml-2" disabled={save.isPending} onClick={back}><ArrowLeft />{job ? "Back to schedule" : "Scheduled jobs"}</Button>
    <PageHeader title={job ? "Edit your schedule" : "Create a scheduled job"} description={job ? "Adjust the rhythm, retention, or name. Your existing snapshots stay put unless your retention policy removes them." : "Choose a volume, find a rhythm, and see exactly when the next recovery points will happen."} />
    <nav aria-label="Schedule setup" className="sticky top-14 z-10 grid grid-cols-4 border bg-background/95 backdrop-blur">
      {steps.map((step, index) => <a key={step.id} href={`#${step.id}`} className="flex items-center justify-center gap-2 border-r px-2 py-3 text-xs last:border-r-0 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:justify-start sm:px-4"><span className={cn("flex size-5 shrink-0 items-center justify-center border font-mono text-[10px]", step.complete ? "border-primary/25 bg-primary/10 text-primary" : "text-muted-foreground")}>{step.complete ? <Check className="size-3" /> : index + 1}</span>{step.label}</a>)}
    </nav>
    <form onSubmit={(event) => { event.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-5 disabled:opacity-70">
          <GuideSection number="01" id="task" title="Choose the task" description="Start with the data you want a recovery point for.">
            <div className="mb-5 flex gap-3 border border-primary/30 bg-primary/5 p-4"><IconTile icon={History} /><div><p className="text-sm font-medium">Take a volume snapshot</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Save a point in time that you can restore into a new volume.</p></div><Check className="ml-auto size-4 shrink-0 text-primary" /></div>
            {job ? <div className="space-y-2"><SectionLabel>Volume</SectionLabel><p className="flex items-center gap-2 font-mono text-sm"><HardDrive className="size-4 text-muted-foreground" />{target?.name ?? "Volume unavailable"}</p><p className="text-xs text-muted-foreground">To use a different volume, create another schedule.</p>{(!target || target.desired_state === "deleted") && <p className="text-xs text-warning">This volume is being deleted or is no longer available. Keep this schedule paused, or create a new schedule for another volume.</p>}</div> : <div className="grid gap-2"><Label htmlFor="schedule-volume">Which volume?</Label><Select value={draft.target_id} onValueChange={(target_id) => { const selected = volumes.find((v) => v.id === target_id); setDraft({ ...draft, target_id, ...(!nameEdited ? { name: selected ? `${selected.name} snapshots`.slice(0, 60) : "" } : {}) }); }}><SelectTrigger id="schedule-volume" className="w-full"><SelectValue placeholder="Choose a volume" /></SelectTrigger><SelectContent>{volumes.filter((v) => v.desired_state !== "deleted").map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}</SelectContent></Select>{!volumes.some((v) => v.desired_state !== "deleted") ? <p className="text-sm text-muted-foreground">Create a volume first, then come back to set its rhythm. <Link to="/ns/$ns/storage" params={{ ns }} className="text-primary underline underline-offset-4">Go to storage</Link></p> : <p className="text-xs text-muted-foreground">Snapshots work whether S3 access is on or off.</p>}</div>}
          </GuideSection>
          <GuideSection number="02" id="timing" title="Set the rhythm" description="Choose a familiar cadence, or write your own cron expression.">
            <div role="radiogroup" aria-label="Frequency" className="grid gap-3 sm:grid-cols-2">
              <Choice group="frequency" value="hourly" selected={timing.mode === "hourly"} onChange={() => setMode("hourly")} icon={Clock3} title="Every hour" description="Frequent recovery points throughout the day." />
              <Choice group="frequency" value="daily" selected={timing.mode === "daily"} onChange={() => setMode("daily")} icon={CalendarDays} title="Every day" description="A regular checkpoint at a time you choose." />
              <Choice group="frequency" value="weekly" selected={timing.mode === "weekly"} onChange={() => setMode("weekly")} icon={History} title="Every week" description="A weekly checkpoint on your chosen day." />
              <Choice group="frequency" value="custom" selected={timing.mode === "custom"} onChange={() => setMode("custom")} icon={Code2} title="Custom cron" description="For intervals and calendars of your own." />
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {timing.mode === "hourly" && <div className="grid gap-2"><Label htmlFor="schedule-minute">Minute past the hour</Label><Input id="schedule-minute" type="number" min={0} max={59} step={1} value={timing.minute} onChange={(event) => setTiming({ ...timing, minute: Number(event.target.value) })} /><p className="text-xs text-muted-foreground">For example, 15 runs at 09:15, 10:15, and so on.</p></div>}
              {timing.mode === "weekly" && <div className="grid gap-2"><Label htmlFor="schedule-weekday">Day of the week</Label><Select value={String(timing.weekday)} onValueChange={(weekday) => setTiming({ ...timing, weekday: Number(weekday) })}><SelectTrigger id="schedule-weekday" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{weekdays.map((day, index) => <SelectItem key={day} value={String(index)}>{day}</SelectItem>)}</SelectContent></Select></div>}
              {(timing.mode === "daily" || timing.mode === "weekly") && <div className="grid gap-2"><Label htmlFor="schedule-time">Time of day</Label><Input id="schedule-time" type="time" value={`${String(timing.hour).padStart(2, "0")}:${String(timing.minute).padStart(2, "0")}`} onChange={(event) => { if (event.target.value) { const [hour, minute] = event.target.value.split(":").map(Number); setTiming({ ...timing, hour, minute }); } }} /></div>}
              {timing.mode === "custom" && <div className="grid gap-2 sm:col-span-2"><Label htmlFor="schedule-expression">Cron expression</Label><Input id="schedule-expression" className="font-mono" maxLength={100} value={timing.custom} onChange={(event) => setTiming({ ...timing, custom: event.target.value })} placeholder="0 */6 * * *" aria-describedby="cron-help" /><p id="cron-help" className="text-xs text-muted-foreground">Minute · hour · day of month · month · weekday</p><div className="flex flex-wrap gap-2">{[["Every 6 hours", "0 */6 * * *"], ["Weekdays at 09:00", "0 9 * * 1-5"]].map(([label, custom]) => <Button key={custom} type="button" variant="outline" size="sm" onClick={() => setTiming({ ...timing, custom })}>{label}</Button>)}</div></div>}
              <div className="grid gap-2 sm:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><Label htmlFor="schedule-timezone">Timezone</Label><Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setDraft({ ...draft, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })}><Globe2 className="size-3" />Use my timezone</Button></div><Input id="schedule-timezone" maxLength={100} value={draft.timezone} onChange={(event) => setDraft({ ...draft, timezone: event.target.value })} placeholder="UTC or Asia/Jakarta" /><p className="text-xs text-muted-foreground">All preview times use this timezone. Local schedules follow daylight-saving changes; UTC stays fixed.</p></div>
            </div>
          </GuideSection>
          <GuideSection number="03" id="retention" title="Keep the history you need" description="Decide what stays as new recovery points arrive.">
            <div role="radiogroup" aria-label="Snapshot retention" className="grid gap-3 sm:grid-cols-2"><Choice group="retention" value="all" selected={retention === "all"} onChange={() => setRetention("all")} icon={Infinity} title="Keep every snapshot" description="You decide when to remove recovery points." /><Choice group="retention" value="limited" selected={retention === "limited"} onChange={() => setRetention("limited")} icon={Layers} title="Keep a rolling collection" description="Make room by removing older recovery points." /></div>
            {retention === "limited" && <div className="mt-5 grid gap-2"><Label htmlFor="schedule-keep">How many completed snapshots?</Label><Input id="schedule-keep" className="max-w-40" type="number" min={1} max={10000} step={1} value={keepCount} onChange={(event) => setKeepCount(event.target.value)} /><p className="text-xs leading-relaxed text-muted-foreground">Keep the newest completed snapshots from this schedule and remove older ones. New captures count only once they’re ready. Manual snapshots and other schedules are left alone. A snapshot needed by an unfinished restore is kept until the restore finishes.</p>{!retentionValid && <p role="alert" className="text-xs text-destructive">Choose a number between 1 and 10000.</p>}</div>}
            <p className="mt-5 border-l-2 border-primary/30 pl-3 text-xs leading-relaxed text-muted-foreground">Snapshots use your namespace’s storage budget as data changes. Keeping fewer recovery points can reduce retained storage.</p>
          </GuideSection>
          <GuideSection number="04" id="review" title="Name it and switch it on" description="Give this routine a name you’ll recognize in your run history.">
            <div className="mb-5 grid gap-2"><Label htmlFor="schedule-name">Schedule name</Label><Input id="schedule-name" maxLength={60} value={draft.name} onChange={(event) => { setNameEdited(true); setDraft({ ...draft, name: event.target.value }); }} placeholder="Daily data snapshots" /></div>
            <div role="radiogroup" aria-label="Activation" className="grid gap-3 sm:grid-cols-2"><Choice group="activation" value="enabled" selected={draft.enabled} onChange={() => setDraft({ ...draft, enabled: true })} disabled={!!job && (!target || target.desired_state === "deleted")} icon={Play} title="Start automatically" description="Begin with the next scheduled run." /><Choice group="activation" value="paused" selected={!draft.enabled} onChange={() => setDraft({ ...draft, enabled: false })} icon={Pause} title="Save paused" description="Set it up now. Switch it on when you’re ready." /></div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Runs use the account that last saved this schedule. You can pause, edit, or try a single run from its details page.</p>
          </GuideSection>
        </fieldset>
        <aside className="grid min-w-0 gap-4 xl:sticky xl:top-36" aria-label="Schedule preview">
          <div className="border border-primary/25 bg-primary/5 p-5 sm:p-6">
            <SectionLabel>Your plan</SectionLabel>
            <p className="mt-4 text-lg font-medium leading-relaxed">Take a snapshot of <span className="break-words text-primary">{target?.name ?? "your volume"}</span>.</p>
            <p className="mt-3 text-sm">{timingLabel(timing)}<span className="mt-1 block font-mono text-xs text-muted-foreground">{timezone || "Choose a timezone"}</span></p>
            <div className="my-5 border-t border-primary/15" />
            <p className="text-sm">{retention === "all" ? "Keep every recovery point." : retentionValid ? `Keep the latest ${keepLast} completed snapshot${keepLast === 1 ? "" : "s"}.` : "Choose how many snapshots to keep."}</p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{draft.enabled ? "Starts with the next scheduled run after you save." : "Saved paused. No automatic runs or retention until you enable it."}</p>
            {target && <p className="mt-4 text-xs text-muted-foreground">Snapshot storage now: <span className="font-mono">{formatStored(target.snapshot_used_bytes ?? 0)}</span></p>}
          </div>
          <div className="border bg-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-medium"><Clock3 className="size-4 text-primary" />{draft.enabled ? "Next five runs" : "If you enable this schedule"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{timezone || "Your selected timezone"}</p>
            {previewChanging || preview.isPending && !!expression && !!timezone ? <div role="status" className="mt-5 grid gap-3"><span className="sr-only">Updating upcoming runs</span>{[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} className="h-5" />)}</div> : preview.isError ? <div role="alert" className="mt-4 grid gap-3"><p className="text-xs leading-relaxed text-destructive">{errorMessage(preview.error)}</p><Button variant="outline" size="sm" type="button" onClick={() => void preview.refetch()}>Try preview again</Button></div> : previewValid ? <ol className="mt-5 grid gap-0">{preview.data!.next_runs.map((date, index) => <li key={date} className="relative flex gap-3 pb-4 last:pb-0"><span className="relative flex w-5 shrink-0 justify-center" aria-hidden>{index < 4 && <span className="absolute top-3 bottom-[-1rem] w-px bg-border" />}<span className={cn("relative mt-1.5 size-2", index === 0 ? "bg-primary" : "border border-primary/40 bg-card")} /></span><div><p className="text-xs leading-relaxed">{scheduleDate(date, preview.data!.timezone)}</p>{index === 0 && <span className="text-[10px] uppercase tracking-wider text-primary">First up</span>}</div></li>)}</ol> : <p className="mt-4 text-xs text-muted-foreground">Enter a time and timezone to see upcoming runs.</p>}
            <p className="mt-5 border-t pt-4 text-xs leading-relaxed text-muted-foreground">A run may be skipped if the runner is unavailable or the previous run is still in progress.</p>
          </div>
          <div className="grid gap-3">
            {save.isError && <p role="alert" className="border border-destructive/30 p-3 text-sm text-destructive">{errorMessage(save.error)}</p>}
            {!sourceValid && <p className="text-xs text-muted-foreground">Choose an available volume to continue.</p>}
            {!draft.name.trim() && <p className="text-xs text-muted-foreground">Give your schedule a name before saving.</p>}
            <Button type="submit" size="lg" className="w-full" disabled={!valid || save.isPending}>{save.isPending ? <Loader2 className="animate-spin" /> : draft.enabled ? <Play /> : <Pause />}{submitText}{!save.isPending && <ArrowRight className="ml-auto" />}</Button>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={back}>Cancel</Button>
          </div>
        </aside>
      </div>
    </form>
  </div>;
}
