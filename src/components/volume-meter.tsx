import { HardDrive } from "lucide-react";
import { formatStorage } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SectionLabel } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function formatStored(bytes: number) {
  const mb = bytes / 1048576;
  if (mb >= 1024) return `${+(mb / 1024).toFixed(2)} GiB`;
  if (mb >= 1) return `${+mb.toFixed(mb >= 10 ? 1 : 2)} MiB`;
  if (bytes <= 0) return "0 MiB";
  return `${Math.max(1, Math.round(bytes / 1024))} KiB`;
}

export function VolumeMeter({ reservedMB, usedBytes, snapshotBytes = 0, limitMB, variant = "compact" }: { reservedMB: number; usedBytes: number; snapshotBytes?: number; limitMB?: number; variant?: "compact" | "card" }) {
  const capacity = Math.max(0, reservedMB * 1048576);
  const snapshots = Math.min(Math.max(0, snapshotBytes), Math.max(0, usedBytes));
  const live = Math.max(0, usedBytes - snapshots);
  const available = Math.max(0, capacity - usedBytes);
  const scale = Math.max(1, limitMB === undefined ? capacity : limitMB * 1048576);
  const allocated = Math.min(100, capacity / scale * 100);
  const liveWidth = capacity > 0 ? Math.min(100, live / capacity * 100) : 0;
  const snapshotWidth = capacity > 0 ? Math.min(100 - liveWidth, snapshots / capacity * 100) : 0;
  const allocation = limitMB === undefined ? `${formatStorage(reservedMB)} allocated · No limit` : `${formatStorage(reservedMB)} of ${formatStorage(limitMB)} allocated`;
  const label = `${formatStored(live)} live · ${formatStored(snapshots)} snapshots · ${allocation}`;
  return (
    <div className={variant === "card" ? "flex flex-col gap-4 border bg-card p-5" : "grid gap-2"}>
      {variant === "card" ? (
        <>
          <div className="flex items-center gap-3">
            <IconTile icon={HardDrive} />
            <SectionLabel as="h2">Volume storage</SectionLabel>
          </div>
          <div>
            <span className="font-mono text-2xl tracking-tight">{formatStored(usedBytes)}</span>
            <span className="ml-2 text-xs text-muted-foreground">used · {allocation}</span>
          </div>
        </>
      ) : <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">Volumes</span>
        <span className="font-mono text-xs text-muted-foreground">{label}</span>
      </div>}
      {(limitMB !== undefined || reservedMB > 0) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div tabIndex={0} className={cn("bg-muted outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring", variant === "card" ? "h-1" : "h-1.5")} role="meter" aria-label="Volume storage allocation" aria-valuemin={0} aria-valuenow={Math.min(capacity, scale)} aria-valuemax={scale} aria-valuetext={`${label} · ${formatStored(available)} available within allocated capacity`}>
              <div className="flex h-full bg-primary/25" style={{ width: `${allocated}%` }}>
                <div className="h-full shrink-0 bg-primary" style={{ width: `${liveWidth}%` }} />
                {snapshots > 0 && <div className="h-full shrink-0 bg-primary/50" style={{ width: `${snapshotWidth}%`, backgroundImage: "repeating-linear-gradient(135deg, transparent 0 2px, var(--primary) 2px 4px)" }} />}
              </div>
            </div>
          </TooltipTrigger>
          <TooltipContent className="grid gap-1">
            <span>Live data: {formatStored(live)}</span>
            <span>Snapshots: {formatStored(snapshots)}</span>
            <span>Available within allocated capacity: {formatStored(available)}</span>
            <span className="max-w-72">Volumes and snapshots share the namespace storage budget. Available space is distributed across its runners.</span>
          </TooltipContent>
        </Tooltip>
      )}
      {variant === "card" && <p className="text-xs leading-relaxed text-muted-foreground">{formatStored(live)} live data · {formatStored(snapshots)} snapshots (striped)</p>}
      {usedBytes >= capacity && capacity > 0 && <p className="text-xs text-warning">Allocated storage is full. Delete snapshots or increase volume capacity to make room.</p>}
      {limitMB !== undefined && reservedMB >= limitMB && <p className={cn("text-xs", reservedMB > limitMB ? "text-destructive" : "text-warning")}>{reservedMB > limitMB ? "Allocation over namespace limit" : "Namespace fully allocated"}</p>}
    </div>
  );
}
