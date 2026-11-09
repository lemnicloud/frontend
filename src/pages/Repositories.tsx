import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronRight, ExternalLink, FileCode2, GitBranch, HardDrive, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Deployment, type Service } from "@/lib/pb";
import { ServiceIcon } from "@/components/service-icon";
import { formatMemory, parseRepo, timeAgo } from "@/lib/format";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";

/** Repository disk in bytes. Under 1 MB stays in KB so a small checkout is not "0 MB". */
export function formatRepoBytes(n: number) {
  if (n <= 0) return "0 MB";
  if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return formatMemory(Math.ceil(n / 1048576));
}

function hasRepo(s: Service) {
  return !!(s.repo_url || s.source_filename);
}

export function RepositoriesSection({ ns }: { ns: string }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const usage = useNamespaceUsage(nsId);
  const services = useQuery({
    queryKey: ["services", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
  const deployments = useQuery({
    queryKey: ["deployments", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("deployments").getList<Deployment>(1, 100, { filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "-created" }),
  });
  const bytes = new Map((usage.data?.used.repos ?? []).map((r) => [r.service_id, r.bytes]));
  const rows = (services.data ?? []).filter(hasRepo).sort((a, b) => (bytes.get(b.id) ?? 0) - (bytes.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const latest = new Map<string, Deployment>();
  for (const d of deployments.data?.items ?? []) {
    if (d.kind === "env_change" || latest.has(d.service)) continue;
    latest.set(d.service, d);
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-medium">Repositories {services.isSuccess && <span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{rows.length}</span>}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Source files used to build your services.</p>
      </div>

      {namespace.isError || services.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">Repositories couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void services.refetch(); }}>Retry</Button></div>
      ) : !nsId || services.isLoading ? (
        <div className="divide-y border">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : rows.length ? (
        <div className={listFrame}>
          {/* Column names for the wide layouts. Each row stacks and labels itself when narrow. */}
          <div aria-hidden className={cn("hidden items-center gap-4 sm:grid", listHeader, "pr-12", repoColumns)}>
            <span>Repository</span>
            <span>Source</span>
            <span className="hidden lg:block">Last activity</span>
            <span className="text-right">Disk used</span>
          </div>
          <div className="divide-y">
            {rows.map((s) => (
              <RepoRow key={s.id} ns={ns} service={s} bytes={usage.isSuccess ? bytes.get(s.id) ?? 0 : undefined} deployed={latest.get(s.id)} />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
          <div className="pixel-corners brand-gradient flex size-12 items-center justify-center text-white">
            <GitBranch className="size-6" />
          </div>
          <div>
            <h2 className="text-lg">No repositories yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">A repository appears here when a service is deployed from git or the editor.</p>
          </div>
        </div>
      )}
    </section>
  );
}

/** The columns, shared by the header and every row. Last activity shows from lg. */
const repoColumns = "sm:grid-cols-[minmax(0,1fr)_8rem_6rem] lg:grid-cols-[minmax(0,1fr)_10rem_10rem_6rem]";

function RepoRow({ ns, service: s, bytes, deployed }: { ns: string; service: Service; bytes?: number; deployed?: Deployment }) {
  const repo = s.repo_url ? parseRepo(s.repo_url) : null;
  return (
    // The name's link covers the row, so the whole row opens the service; the repository link sits above it.
    <div className={cn("group relative grid items-center gap-4 p-4 pr-11 transition-colors hover:bg-muted/20 sm:pr-12 sm:pl-5", repoColumns)}>
      <div className="flex min-w-0 items-center gap-3">
        <div className="pixel-corners flex size-9 shrink-0 items-center justify-center border bg-muted/30">{s.repo_url ? <GitBranch className="size-4 text-muted-foreground" /> : <FileCode2 className="size-4 text-muted-foreground" />}</div>
        <div className="min-w-0">
          <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="block truncate font-mono text-sm font-medium group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{s.name}</Link>
          {repo ? <a href={`https://${repo.host}/${repo.path}`} target="_blank" rel="noreferrer" className="relative z-10 mt-1 flex w-fit max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><span className="truncate">{repo.host}/{repo.path}</span><ExternalLink className="size-3 shrink-0" /></a> : <p className="mt-1 truncate text-xs text-muted-foreground">{s.source_filename || s.repo_url}</p>}
        </div>
      </div>
      <div className="min-w-0 text-xs text-muted-foreground"><span className="inline-flex max-w-full items-center gap-1.5 border px-2 py-1">{s.repo_url ? <GitBranch className="size-3 shrink-0" /> : <FileCode2 className="size-3 shrink-0" />}<span className="truncate font-mono">{s.repo_url ? s.ref || "master" : "Editor"}</span></span></div>
      <p className="hidden text-xs text-muted-foreground lg:block">{deployed ? timeAgo(deployed.created) : "None recently"}</p>
      <div className="text-sm sm:text-right"><span className="mr-2 text-xs text-muted-foreground sm:hidden">Disk used</span><span className="font-mono">{bytes === undefined ? "—" : formatRepoBytes(bytes)}</span></div>
      <ChevronRight aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:right-5" />
    </div>
  );
}

const cacheColumns = "sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_6rem]";

function cacheUsers(parent: Service, branchCount: number) {
  if (branchCount === 0) return "This service";
  const branches = branchCount === 1 ? "1 branch" : `${branchCount} branches`;
  return `${parent.name} and ${branches}`;
}

function clearCacheConfirm(name: string, shared: boolean) {
  if (shared) return `This clears the build cache for ${name} and its branches. Their next builds download and compile everything again.`;
  return `This clears the build cache for ${name}. Its next build downloads and compiles everything again.`;
}

export function BuildCachesSection({ ns }: { ns: string }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const usage = useNamespaceUsage(nsId);
  const services = useQuery({
    queryKey: ["services", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
  const byId = new Map((services.data ?? []).map((s) => [s.id, s]));
  const branchCount = new Map<string, number>();
  for (const s of services.data ?? []) {
    if (s.parent) branchCount.set(s.parent, (branchCount.get(s.parent) ?? 0) + 1);
  }
  const rows = (usage.data?.used.build_caches ?? [])
    .map((c) => ({ cache: c, service: byId.get(c.service_id) }))
    .filter((row): row is { cache: { service_id: string; bytes: number }; service: Service } => !!row.service)
    .sort((a, b) => b.cache.bytes - a.cache.bytes || a.service.name.localeCompare(b.service.name));

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-medium">Build caches {services.isSuccess && <span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{rows.length}</span>}</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Files a build keeps so the next one can reuse them.</p>
      </div>
      {namespace.isError || services.isError || usage.isError ? (
        <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">Build caches couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void services.refetch(); void usage.refetch(); }}>Retry</Button></div>
      ) : !nsId || services.isLoading || usage.isLoading ? (
        <div className="divide-y border">{[0, 1].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : rows.length ? (
        <div className={listFrame}>
          <div aria-hidden className={cn("hidden items-center gap-4 sm:grid", listHeader, cacheColumns)}>
            <span>Service</span>
            <span>Used by</span>
            <span className="text-right">Disk used</span>
          </div>
          <div className="divide-y">
            {rows.map((row) => (
              <CacheRow key={row.service.id} ns={ns} nsId={nsId} service={row.service} bytes={row.cache.bytes} branchCount={branchCount.get(row.service.id) ?? 0} />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
          <div className="pixel-corners brand-gradient flex size-12 items-center justify-center text-white">
            <HardDrive className="size-6" />
          </div>
          <div>
            <h2 className="text-lg">No build caches yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">A build cache appears here after a service’s first build.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function CacheRow({ ns, nsId, service, bytes, branchCount }: { ns: string; nsId: string; service: Service; bytes: number; branchCount: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const clear = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/build-cache/clear`, { method: "POST" }),
    onSuccess: () => {
      setOpen(false);
      toast.success("Build cache cleared. The next build starts fresh.");
      void qc.invalidateQueries({ queryKey: ["usage", nsId] });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  const shared = branchCount > 0;
  return (
    <>
    <div className={cn("grid items-center gap-4 p-4 sm:px-5", cacheColumns)}>
      <div className="flex min-w-0 items-center gap-3">
        <ServiceIcon service={service} />
        <Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="truncate font-mono text-sm font-medium hover:text-primary">{service.name}</Link>
      </div>
      <p className="text-sm text-muted-foreground"><span className="mr-2 text-xs sm:hidden">Used by</span>{cacheUsers(service, branchCount)}</p>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="font-mono text-sm">{formatRepoBytes(bytes)}</span>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Clear</Button>
      </div>
    </div>
    <Dialog open={open} onOpenChange={(next) => !clear.isPending && setOpen(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clear build cache?</DialogTitle>
          <DialogDescription>{clearCacheConfirm(service.name, shared)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={clear.isPending} onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={clear.isPending} onClick={() => clear.mutate()}>{clear.isPending && <Loader2 className="animate-spin" />}Clear cache</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
