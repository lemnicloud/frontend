import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, FileCode2, GitBranch } from "lucide-react";
import { pb, type Deployment, type Service } from "@/lib/pb";
import { formatMemory, parseRepo, timeAgo } from "@/lib/format";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";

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
