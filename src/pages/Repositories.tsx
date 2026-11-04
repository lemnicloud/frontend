import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { pb, type Service } from "@/lib/pb";
import { formatMemory, parseRepo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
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

function repoLabel(s: Service) {
  if (s.repo_url) {
    const repo = parseRepo(s.repo_url);
    const name = repo ? `${repo.host}/${repo.path}` : s.repo_url;
    return s.ref ? `${name} @ ${s.ref}` : name;
  }
  return s.source_filename;
}

export function RepositoriesPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/repositories" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const usage = useNamespaceUsage(nsId);
  const services = useQuery({
    queryKey: ["services", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
  const bytes = new Map((usage.data?.used.repos ?? []).map((r) => [r.service_id, r.bytes]));
  const rows = (services.data ?? []).filter(hasRepo).sort((a, b) => (bytes.get(b.id) ?? 0) - (bytes.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const limit = usage.data?.limits.limit_repo_mb;
  const used = usage.data?.used.repo_mb ?? 0;
  const share = limit ? Math.min(1, used / limit) : 0;

  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl">Repositories</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">Checkouts for this namespace. The size is the git store plus every release still kept for that service.</p>
      </div>

      <div className="grid max-w-xl gap-2">
        <div className="flex items-baseline justify-between gap-4 text-sm">
          <span className="font-medium">Storage</span>
          <span className="font-mono text-xs text-muted-foreground">
            {limit === undefined ? `${formatMemory(used)} · No limit` : `${formatMemory(used)} of ${formatMemory(limit)}`}
          </span>
        </div>
        {limit !== undefined && (
          <div className="h-1.5 bg-muted" role="meter" aria-label="Storage" aria-valuenow={used} aria-valuemax={limit}>
            <div className={cn("h-full", used > limit ? "bg-destructive" : share >= 0.9 ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} />
          </div>
        )}
      </div>

      {services.isLoading ? (
        <Skeleton className="h-40" />
      ) : rows.length ? (
        <ul className="divide-y border">
          {rows.map((s) => (
            <li key={s.id} className="flex items-baseline justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="font-medium hover:underline">
                  {s.name}
                </Link>
                <p className="truncate font-mono text-xs text-muted-foreground">{repoLabel(s)}</p>
              </div>
              <span className="shrink-0 font-mono text-sm">{formatRepoBytes(bytes.get(s.id) ?? 0)}</span>
            </li>
          ))}
        </ul>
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
    </div>
  );
}
