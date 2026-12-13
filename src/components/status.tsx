import { cn } from "@/lib/utils";
import type { Cell, Deployment, Service } from "@/lib/pb";

export type Health = "ready" | "deploying" | "degraded" | "failed" | "stopped" | "idle" | "unpaid" | "sleeping" | "waking";

const styles: Record<Health, { dot: string; label: string }> = {
  sleeping: { dot: "bg-muted-foreground/40", label: "Sleeping" },
  waking: { dot: "bg-warning animate-pulse motion-reduce:animate-none", label: "Waking" },
  ready: { dot: "bg-success", label: "Ready" },
  deploying: { dot: "bg-warning animate-pulse motion-reduce:animate-none", label: "Deploying" },
  degraded: { dot: "bg-warning", label: "Degraded" },
  failed: { dot: "bg-destructive", label: "Failed" },
  stopped: { dot: "bg-muted-foreground", label: "Stopped" },
  idle: { dot: "bg-muted-foreground/40", label: "Not deployed" },
  unpaid: { dot: "bg-destructive", label: "Below zero" },
};

/** A service's health from its cells and its latest deployment. unpaid means the namespace balance is below zero and this tier has a price. */
export function serviceHealth(service: Service, cells: Cell[], latest?: Pick<Deployment, "status">, unpaid = false): Health {
  if (unpaid && service.cell_count > 0) return "unpaid";
  if (!service.release) return latest?.status === "failed" ? "failed" : latest ? "deploying" : "idle";
  if (service.desired_state === "stopped" || service.cell_count === 0) return "stopped";
  if (service.ondemand) {
    const allocated = cells.filter(c => c.desired_state === "running");
    if (allocated.some(c => c.actual_state === "running" && c.ready_at)) return "ready";
    if (service.waking_since || allocated.some(c => ["pending", "starting"].includes(c.actual_state))) return "waking";
    if (!allocated.length) return "sleeping";
  }
  if (latest && (latest.status === "checking_out" || latest.status === "building" || latest.status === "rolling_out" || latest.status === "pending")) return "deploying";
  const healthy = cells.filter((c) => c.desired_state === "running" && c.actual_state === "running").length;
  if (healthy >= service.cell_count) return "ready";
  if (latest?.status === "failed") return "failed";
  return healthy > 0 ? "degraded" : "deploying";
}

export function healthLabel(health: Health) {
  return styles[health].label;
}

export function StatusDot({ health, className }: { health: Health; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0", styles[health].dot, className)} />;
}

/** Status is never color alone: a dot and a label. */
export function StatusLabel({ health, className }: { health: Health; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm whitespace-nowrap", className)}>
      <StatusDot health={health} />
      {healthLabel(health)}
    </span>
  );
}

const cellHealth: Record<string, Health> = {
  running: "ready",
  starting: "deploying",
  pending: "deploying",
  stopping: "stopped",
  stopped: "stopped",
  failed: "failed",
};

export function CellState({ cell }: { cell: Cell }) {
  const state = cell.desired_state === "stopped" ? "stopping" : cell.actual_state || "pending";
  return (
    <span className="inline-flex items-center gap-2 text-sm capitalize">
      <StatusDot health={cellHealth[state] ?? "deploying"} />
      {state}
    </span>
  );
}

const deployHealth: Record<string, Health> = {
  succeeded: "ready",
  failed: "failed",
  pending: "deploying",
  checking_out: "deploying",
  building: "deploying",
  rolling_out: "deploying",
};

export function DeploymentState({ deployment }: { deployment: Deployment }) {
  const label: Record<string, string> = { succeeded: "Ready", failed: "Failed", pending: "Queued", checking_out: "Checking out", building: "Building", rolling_out: "Rolling out" };
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <StatusDot health={deployHealth[deployment.status] ?? "deploying"} />
      {label[deployment.status] ?? deployment.status}
    </span>
  );
}
