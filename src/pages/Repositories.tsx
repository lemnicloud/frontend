import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileCode2, GitBranch } from "lucide-react";
import { pb, type Deployment, type Service } from "@/lib/pb";
import { formatMemory, parseRepo, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Repository disk in bytes. Under 1 MB stays in KB so a small checkout is not "0 MB". */
function formatRepoBytes(n: number) {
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
  const limit = usage.data?.limits.limit_repo_mb;
  const used = usage.data?.used.repo_mb ?? 0;
  const total = rows.reduce((sum, s) => sum + (bytes.get(s.id) ?? 0), 0);
  const latest = new Map<string, Deployment>();
  for (const d of deployments.data?.items ?? []) {
    if (d.kind === "env_change" || latest.has(d.service)) continue;
    latest.set(d.service, d);
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-medium">Repositories</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Git checkouts and editor files. Applications such as PostgreSQL are left out.</p>
      </div>

      {usage.isLoading ? (
        <Skeleton className="h-28" />
      ) : (
        <UsageSummary used={used} limit={limit} />
      )}

      {services.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : rows.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
          {rows.map((s) => (
            <RepoCard key={s.id} ns={ns} service={s} bytes={bytes.get(s.id) ?? 0} limit={limit} total={total} deployed={latest.get(s.id)} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
          <div className="brand-gradient flex size-12 items-center justify-center text-white">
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

function UsageSummary({ used, limit }: { used: number; limit?: number }) {
  const capped = limit !== undefined;
  const share = limit ? Math.min(1, used / limit) : capped && used > 0 ? 1 : 0;
  const over = limit !== undefined && used > limit;
  const left = limit !== undefined ? Math.max(0, limit - used) : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Repository disk</CardTitle>
        <CardDescription>
          {limit === undefined ? "This namespace has no repository cap." : over ? `${formatMemory(used - limit)} over the ${formatMemory(limit)} cap.` : `${formatMemory(left)} left of ${formatMemory(limit)}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <span className={cn("font-mono text-2xl", over && "text-destructive")}>{formatMemory(used)}</span>
          <span className="font-mono text-xs text-muted-foreground">{capped ? `of ${formatMemory(limit)}` : "No limit"}</span>
        </div>
        {capped && (
          <div className="h-1.5 bg-muted" role="meter" aria-label="Repository disk" aria-valuenow={used} aria-valuemax={limit}>
            <div className={cn("h-full", over ? "bg-destructive" : share >= 0.9 ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RepoCard({ ns, service: s, bytes, limit, total, deployed }: { ns: string; service: Service; bytes: number; limit?: number; total: number; deployed?: Deployment }) {
  const repo = s.repo_url ? parseRepo(s.repo_url) : null;
  const cap = limit !== undefined ? limit * 1048576 : 0;
  const share = cap > 0 ? Math.min(1, bytes / cap) : cap === 0 && limit !== undefined ? (bytes > 0 ? 1 : 0) : total > 0 ? bytes / total : 0;
  const over = limit !== undefined && (cap === 0 ? bytes > 0 : bytes > cap);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate font-mono">
              <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="hover:underline">
                {s.name}
              </Link>
            </CardTitle>
            {repo ? (
              <a href={`https://${repo.host}/${repo.path}`} target="_blank" rel="noreferrer" className="mt-1 flex w-fit max-w-full items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline">
                <span className="truncate font-mono text-xs">{repo.host}/{repo.path}</span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
            ) : (
              <CardDescription className="flex items-center gap-1.5 truncate font-mono text-xs">
                <FileCode2 className="size-3.5 shrink-0" />
                {s.repo_url || s.source_filename}
              </CardDescription>
            )}
          </div>
          <span className="shrink-0 border px-1.5 py-0.5 text-xs text-muted-foreground">{s.repo_url ? "Git" : "Editor"}</span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {s.repo_url && (
          <span className="inline-flex w-fit items-center gap-1 border px-1.5 py-0.5 font-mono text-xs">
            <GitBranch className="size-3" />
            {s.ref || "master"}
          </span>
        )}
        <p className="text-xs text-muted-foreground">{deployed ? `Deployed ${timeAgo(deployed.created)}` : "Never deployed"}</p>
        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-4 text-xs">
            <span className="text-muted-foreground">Disk</span>
            <span className={cn("font-mono", over && "text-destructive")}>{formatRepoBytes(bytes)}</span>
          </div>
          <div
            className="h-1.5 bg-muted"
            role="meter"
            aria-label={`${s.name} repository disk`}
            aria-valuenow={bytes}
            aria-valuemax={cap || total || undefined}
          >
            <div className={cn("h-full", over ? "bg-destructive" : "bg-primary")} style={{ width: `${share * 100}%` }} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
