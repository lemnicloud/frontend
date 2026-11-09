import { useParams } from "@tanstack/react-router";
import { GitBranch, HardDrive } from "lucide-react";
import { BuildCachesSection, RepositoriesSection } from "@/pages/Repositories";
import { VolumesSection } from "@/pages/Volumes";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { formatMemory } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function StoragePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/storage" });
  const namespace = useNamespace(ns);
  const usage = useNamespaceUsage(namespace.data?.id);
  return (
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-medium">Storage</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your source files and persistent data.</p>
      </div>
      {namespace.isError || usage.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          Storage usage couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void usage.refetch(); }}>Retry</Button>
        </div>
      ) : !usage.data ? (
        <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <StorageUsage label="Repository & build cache storage" icon={GitBranch} used={usage.data.used.repo_mb} limit={usage.data.limits.limit_repo_mb} description="Source files, Git checkouts and build caches" />
          <StorageUsage label="Volume capacity" icon={HardDrive} used={usage.data.used.storage_mb} limit={usage.data.limits.storage_mb} description={`${formatMemory(Math.ceil(usage.data.used.volume_used_bytes / 1048576))} of data stored · capacity reserved by volumes`} />
        </div>
      )}
      <RepositoriesSection ns={ns} />
      <BuildCachesSection ns={ns} />
      <VolumesSection ns={ns} />
    </div>
  );
}

function StorageUsage({ label, icon: Icon, used, limit, description }: { label: string; icon: typeof HardDrive; used: number; limit?: number; description: string }) {
  const over = limit !== undefined && used > limit;
  const share = limit ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
  return (
    <div className="flex flex-col gap-4 border bg-card p-5">
      <div className="flex items-center gap-2 text-sm font-medium"><Icon className="size-4 text-muted-foreground" />{label}</div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div><span className={cn("font-mono text-2xl tracking-tight", over && "text-destructive")}>{formatMemory(used)}</span><span className="ml-2 text-xs text-muted-foreground">{limit === undefined ? "used · no limit" : `of ${formatMemory(limit)}`}</span></div>
        {limit !== undefined && <span className={cn("text-xs text-muted-foreground", over && "text-destructive")}>{over ? `${formatMemory(used - limit)} over capacity` : `${formatMemory(limit - used)} available`}</span>}
      </div>
      {limit !== undefined && <div className="h-1 bg-muted" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(1, limit)} aria-valuenow={Math.min(used, Math.max(1, limit))} aria-valuetext={`${formatMemory(used)} of ${formatMemory(limit)}`}><div className={cn("h-full bg-primary", over && "bg-destructive")} style={{ width: `${share * 100}%` }} /></div>}
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}
