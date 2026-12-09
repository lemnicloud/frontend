import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRealtimeInvalidation, type RealtimeRule } from "@/hooks/use-realtime";
import { currentUser, pb, type MemberInfo, type Volume } from "@/lib/pb";
import { useNamespace } from "@/pages/Overview";
import { useVolumes } from "@/pages/Volumes";
import { cronRunsWithin } from "@/lib/cron";

export type ScheduledJob = {
  id: string; name: string; kind: string; target_id: string;
  expression: string; timezone: "UTC"; enabled: boolean;
  config: { keep_last?: number; connection?: string };
  next_run: string; last_run: string; last_status: string;
  last_error: string; maintenance_error: string;
};
export type JobRun = {
  id: string; scheduled_for: string; started_at: string; finished_at: string;
  status: "running" | "succeeded" | "failed" | "skipped";
  message: string; result_id: string; backup?: { filename: string; file_id: string; file_url: string; bytes: number; archived_bytes?: number };
};
export type JobDraft = Pick<ScheduledJob, "name" | "kind" | "target_id" | "expression" | "timezone" | "enabled" | "config">;
export function jobPayload(job: ScheduledJob): JobDraft {
  return { name: job.name, kind: job.kind, target_id: job.target_id, expression: job.expression, timezone: "UTC", enabled: job.enabled, config: job.config };
}
export function newJobDraft(volume?: Volume): JobDraft {
  return { name: volume ? `${volume.name} snapshots`.slice(0, 60) : "", kind: "volume.snapshot", target_id: volume?.id ?? "", expression: "0 0 * * *", timezone: "UTC", enabled: true, config: { keep_last: 0 } };
}
export function useScheduleContext(ns: string) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const volumes = useVolumes(nsId);
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  return { namespace, nsId, volumes, members, writer: !!role && role !== "viewer" };
}
export function useScheduledJobs(nsId?: string) {
  return useQuery({ queryKey: ["scheduled-jobs", nsId], enabled: !!nsId, queryFn: () => pb.send<ScheduledJob[]>(`/api/namespaces/${nsId}/scheduled-jobs`, {}), refetchInterval: 60_000 });
}
export function useScheduledJob(nsId?: string, job?: string) {
  return useQuery({ queryKey: ["scheduled-job", nsId, job], enabled: !!nsId && !!job, queryFn: () => pb.send<ScheduledJob>(`/api/namespaces/${nsId}/scheduled-jobs/${job}`, {}), refetchInterval: 60_000 });
}
export function useJobRuns(nsId?: string, job?: string) {
  return useQuery({ queryKey: ["scheduled-job-runs", nsId, job], enabled: !!nsId && !!job, queryFn: () => pb.send<JobRun[]>(`/api/namespaces/${nsId}/scheduled-jobs/${job}/runs`, {}), refetchInterval: 60_000 });
}

/** Keeps a schedule list or detail current from the scheduled_jobs records. */
export function useScheduleRealtime(nsId?: string, job?: string) {
  const rules: RealtimeRule[] = [
    { collection: "scheduled_jobs", topic: "*", fields: "id,namespace", match: (record) => record.namespace === nsId, keys: [["scheduled-jobs", nsId]] },
    ...(job ? [
      { collection: "scheduled_jobs", topic: job, fields: "id,namespace", match: (record) => record.id === job, keys: [["scheduled-job", nsId, job]] },
      { collection: "scheduled_job_runs", topic: "*", fields: "id,job,namespace", match: (record) => record.job === job, keys: [["scheduled-job-runs", nsId, job]] },
    ] as RealtimeRule[] : []),
  ];
  useRealtimeInvalidation(rules, !!nsId);
}
export function useRefreshSchedules(nsId?: string) {
  const qc = useQueryClient();
  return async () => { await Promise.all([
    qc.invalidateQueries({ queryKey: ["scheduled-jobs", nsId] }),
    qc.invalidateQueries({ queryKey: ["scheduled-job", nsId] }),
    qc.invalidateQueries({ queryKey: ["scheduled-job-runs", nsId] }),
    qc.invalidateQueries({ queryKey: ["volume-snapshots"] }),
  ]); };
}
export function scheduleDate(value: string) {
  if (!value) return "—";
  try { return new Date(value.replace(" ", "T")).toLocaleString(undefined, { timeZone: "UTC", timeZoneName: "short" }); }
  catch { return value; }
}
export type TimingMode = "hourly" | "daily" | "weekly" | "custom";
export type Timing = { mode: TimingMode; minute: number; hour: number; weekday: number; custom: string };
export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function readTiming(expression: string): Timing {
  const parts = expression.trim().split(/\s+/);
  const base: Timing = { mode: "custom", minute: 0, hour: 0, weekday: 0, custom: expression };
  const numeric = (value: string, max: number) => /^\d+$/.test(value) && Number(value) <= max;
  if (parts.length !== 5 || !numeric(parts[0], 59) || parts[2] !== "*" || parts[3] !== "*") return base;
  base.minute = Number(parts[0]);
  if (parts[1] === "*" && parts[4] === "*") return { ...base, mode: "hourly" };
  if (!numeric(parts[1], 23)) return base;
  base.hour = Number(parts[1]);
  if (parts[4] === "*") return { ...base, mode: "daily" };
  if (numeric(parts[4], 6)) return { ...base, mode: "weekly", weekday: Number(parts[4]) };
  return base;
}
export function timingExpression(timing: Timing) {
  if (timing.mode === "hourly") return `${timing.minute} * * * *`;
  if (timing.mode === "daily") return `${timing.minute} ${timing.hour} * * *`;
  if (timing.mode === "weekly") return `${timing.minute} ${timing.hour} * * ${timing.weekday}`;
  return timing.custom.trim();
}
export function timingLabel(timing: Timing) {
  const time = `${String(timing.hour).padStart(2, "0")}:${String(timing.minute).padStart(2, "0")}`;
  if (timing.mode === "hourly") return `Hourly at :${String(timing.minute).padStart(2, "0")}`;
  if (timing.mode === "daily") return `Daily at ${time}`;
  if (timing.mode === "weekly") return `Weekly · ${weekdays[timing.weekday]} ${time}`;
  return timing.custom.trim() || "Custom cron";
}

/** What one export of this volume would cost now: its file data, rounded up to the next MB, at the export price. */
export function exportRunCost(volume: { logical_bytes?: number; live_used_bytes?: number } | undefined, perMB: number) {
  if (!volume || perMB <= 0) return 0;
  const bytes = volume.logical_bytes || volume.live_used_bytes || 0;
  return bytes > 0 ? Math.ceil(bytes / 1048576) * perMB : 0;
}

/** What the enabled volume-export schedules cost over the next 30 days: each schedule's runs in that
    time, times its volume's cost per export at the current size and price. Manual runs aren't counted. */
export function scheduledExportsCost(jobs: ScheduledJob[], volumes: Volume[], perMB: number, now: Date) {
  if (perMB <= 0) return 0;
  const byId = new Map(volumes.map((v) => [v.id, v]));
  let total = 0;
  for (const job of jobs) {
    if (job.kind !== "volume.export" || !job.enabled) continue;
    const perRun = exportRunCost(byId.get(job.target_id), perMB);
    if (perRun > 0) total += perRun * (cronRunsWithin(job.expression, now, 30) ?? 0);
  }
  return total;
}
