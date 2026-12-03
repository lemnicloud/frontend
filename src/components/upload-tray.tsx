import { Check, Clock, FileUp, Loader2, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One file on its way to a volume. state is a known phase, or an error message. */
export type Transfer = {
  id: number;
  name: string;
  size: number;
  loaded: number;
  state: string; // "Queued" | "Uploading" | "Completed" | "Cancelled" | "Skipped" | an error
  startedAt?: number;
  finishedAt?: number;
  /** Smoothed bytes per second while uploading. */
  speed: number;
  /** Recent speeds, oldest first, for the little graph. */
  samples: number[];
  /** When speed was last measured, and how much had arrived then. */
  measuredAt?: number;
  measuredLoaded?: number;
  xhr?: XMLHttpRequest;
};

const SAMPLES = 40;

/** A transfer's speed and history after a progress event: an average that settles quickly but
    doesn't jump with every packet, sampled at most every 400ms. */
export function measure(t: Transfer, loaded: number, now = performance.now()): Partial<Transfer> {
  if (t.measuredAt === undefined || t.measuredLoaded === undefined) return { loaded, measuredAt: now, measuredLoaded: loaded, startedAt: t.startedAt ?? now };
  const dt = (now - t.measuredAt) / 1000;
  if (dt < 0.4) return { loaded };
  const instant = Math.max(0, (loaded - t.measuredLoaded) / dt);
  const speed = t.speed ? t.speed * 0.6 + instant * 0.4 : instant;
  return { loaded, speed, measuredAt: now, measuredLoaded: loaded, samples: [...t.samples, speed].slice(-SAMPLES) };
}

export function formatBytes(n: number) {
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds)) return "";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
}

type Phase = "queued" | "uploading" | "saving" | "done" | "cancelled" | "skipped" | "failed";

function phaseOf(t: Transfer): Phase {
  if (t.state === "Queued") return "queued";
  if (t.state === "Uploading") return t.size > 0 && t.loaded >= t.size ? "saving" : "uploading";
  if (t.state === "Completed") return "done";
  if (t.state === "Cancelled") return "cancelled";
  if (t.state === "Skipped") return "skipped";
  return "failed";
}

const percentOf = (t: Transfer) => (t.size > 0 ? Math.min(100, (t.loaded / t.size) * 100) : phaseOf(t) === "done" ? 100 : 0);

/** The uploads started from the file browser, newest last, with a summary across them. They
    keep going while other folders are browsed; onCancelAll, when given, stops them all. */
export function UploadTray({ transfers, onClearFinished, onCancelAll }: { transfers: Transfer[]; onClearFinished: () => void; onCancelAll?: () => void }) {
  const active = transfers.filter((t) => t.state === "Uploading");
  const queued = transfers.filter((t) => t.state === "Queued");
  const finished = transfers.filter((t) => t.state !== "Uploading" && t.state !== "Queued");
  const speed = active.reduce((sum, t) => sum + t.speed, 0);
  const left = [...active, ...queued].reduce((sum, t) => sum + Math.max(0, t.size - t.loaded), 0);

  return (
    <section className="min-w-0 border bg-card" aria-label="Uploads">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-3">
        <h2 className="text-sm font-medium">Uploads</h2>
        <p className="order-last min-w-0 basis-full font-mono text-xs text-muted-foreground tabular-nums sm:order-none sm:flex-1 sm:basis-auto">
          {active.length || queued.length ? (
            <>
              {active.length + queued.length} in progress
              {speed > 0 && <> · {formatBytes(speed)}/s</>}
              {speed > 0 && left > 0 && <> · {formatDuration(left / speed)} left</>}
            </>
          ) : (
            <>{finished.filter((t) => phaseOf(t) === "done").length} of {transfers.length} uploaded</>
          )}
        </p>
        <div className="ml-auto flex items-center gap-1 sm:ml-0">
          {!!finished.length && <Button variant="ghost" size="sm" onClick={onClearFinished}>Clear finished</Button>}
          {onCancelAll && (active.length > 0 || queued.length > 0) && <Button variant="ghost" size="sm" onClick={onCancelAll}>Cancel all</Button>}
        </div>
      </div>
      <ul className="divide-y">
        {transfers.map((t) => <UploadRow key={t.id} transfer={t} />)}
      </ul>
    </section>
  );
}

function UploadRow({ transfer: t }: { transfer: Transfer }) {
  const phase = phaseOf(t);
  const percent = percentOf(t);
  const elapsed = ((t.finishedAt ?? performance.now()) - (t.startedAt ?? performance.now())) / 1000;
  const Icon = { queued: Clock, uploading: FileUp, saving: Loader2, done: Check, cancelled: X, skipped: X, failed: TriangleAlert }[phase];
  const live = phase === "uploading" || phase === "saving";

  let detail: React.ReactNode;
  switch (phase) {
    case "queued":
      detail = `${formatBytes(t.size)} · waiting`;
      break;
    case "uploading":
      detail = (
        <>
          {formatBytes(t.loaded)} of {formatBytes(t.size)}
          {t.speed > 0 && <> · {formatBytes(t.speed)}/s · {formatDuration((t.size - t.loaded) / t.speed)} left</>}
        </>
      );
      break;
    case "saving":
      detail = `${formatBytes(t.size)} sent · saving on the volume…`;
      break;
    case "done":
      detail = elapsed > 0.5 ? `${formatBytes(t.size)} in ${formatDuration(elapsed)} · ${formatBytes(t.size / elapsed)}/s on average` : `${formatBytes(t.size)} uploaded`;
      break;
    case "cancelled":
      detail = t.loaded ? `Cancelled after ${formatBytes(t.loaded)}` : "Cancelled";
      break;
    case "skipped":
      detail = "Skipped: a file with this name is already there";
      break;
    default:
      detail = t.state;
  }

  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3">
      <span className={cn("pixel-corners flex size-8 items-center justify-center bg-muted", phase === "failed" ? "text-destructive" : "text-muted-foreground")} aria-hidden>
        <Icon className={cn("size-4", phase === "saving" && "animate-spin")} />
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-xs" title={t.name}>{t.name}</p>
        <p className={cn("mt-0.5 text-xs tabular-nums sm:truncate", phase === "failed" ? "text-destructive" : "text-muted-foreground")}>{detail}</p>
      </div>
      <div className="flex items-center gap-2">
        {phase === "uploading" && t.samples.length > 1 && <SpeedGraph samples={t.samples} />}
        <span className={cn("w-12 text-right font-mono text-xs tabular-nums", live ? "text-foreground" : "text-muted-foreground")}>
          {phase === "failed" || phase === "cancelled" || phase === "skipped" ? "—" : `${Math.floor(percent)}%`}
        </span>
        {(phase === "uploading" || phase === "queued") && t.xhr && (
          <Button variant="ghost" size="icon-sm" aria-label={`Cancel ${t.name}`} onClick={() => t.xhr?.abort()}>
            <X className="size-3" />
          </Button>
        )}
      </div>
      {live && <Bar percent={percent} label={`${t.name} upload`} />}
    </li>
  );
}

/** A thin bar like the console's usage meters. */
function Bar({ percent, label }: { percent: number; label: string }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="col-span-3 h-1 bg-muted" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(p)}>
      <div className="h-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${p}%` }} />
    </div>
  );
}

/** The last few seconds of upload speed as a tiny step chart, scaled to its own peak. */
function SpeedGraph({ samples }: { samples: number[] }) {
  const peak = Math.max(...samples, 1);
  const w = 48;
  const h = 16;
  const step = w / (SAMPLES - 1);
  const start = w - (samples.length - 1) * step;
  const points = samples.map((v, i) => `${(start + i * step).toFixed(1)},${(h - 1 - (v / peak) * (h - 2)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="hidden h-4 w-12 sm:block" aria-hidden>
      <polyline points={points} fill="none" stroke="var(--muted-foreground)" strokeWidth="1.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
