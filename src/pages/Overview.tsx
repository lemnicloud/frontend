import { useRef, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Boxes, ExternalLink, GitBranch, GitCommitHorizontal, Lock, Package, Plus, Rocket, Search, Workflow } from "lucide-react";
import { pb, serviceHost, type Cell, type Deployment, type Namespace, type NamespaceUsage, type Model, type Service } from "@/lib/pb";
import { formatCredits, parseRepo, shortSha, timeAgo } from "@/lib/format";
import { serviceHealth, StatusLabel } from "@/components/status";
import { allRuntimes, findTier, useModels, usePlatformInfo } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function useNamespace(slug: string) {
  return useQuery({
    queryKey: ["namespace", slug],
    queryFn: () => pb.collection("namespaces").getFirstListItem<Namespace>(pb.filter("slug = {:s}", { s: slug })),
  });
}

/** A namespace's limits and what it has allocated against them. */
export function useNamespaceUsage(nsId?: string) {
  return useQuery({
    queryKey: ["usage", nsId],
    enabled: !!nsId,
    queryFn: () => pb.send<NamespaceUsage>(`/api/namespaces/${nsId}/usage`, {}),
  });
}

export function OverviewPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns" });
  const namespace = useNamespace(ns);
  const [query, setQuery] = useState("");
  const nsId = namespace.data?.id;
  const live = { enabled: !!nsId, refetchInterval: 3000 };
  const services = useQuery({
    queryKey: ["services", nsId],
    ...live,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "-updated", expand: "release" }),
  });
  const cells = useQuery({
    queryKey: ["cells", nsId],
    ...live,
    queryFn: () => pb.collection("cells").getFullList<Cell>({ filter: pb.filter("namespace = {:n}", { n: nsId }) }),
  });
  const deployments = useQuery({
    queryKey: ["deployments", nsId],
    ...live,
    queryFn: () => pb.collection("deployments").getList<Deployment>(1, 100, { filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "-created", expand: "release" }),
  });
  const models = useModels();
  const info = usePlatformInfo();

  const list = (services.data ?? []).filter((s) => s.name.includes(query.toLowerCase()) || s.repo_url.includes(query));

  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl">Services</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything running in {ns}.
            {namespace.data && (
              <>
                {" "}
                <span className={namespace.data.credits < 0 ? "font-mono text-destructive" : "font-mono text-foreground"}>{formatCredits(namespace.data.credits ?? 0)}</span> credits.
              </>
            )}
          </p>
        </div>
        <Button asChild size="lg">
          <Link to="/ns/$ns/new" params={{ ns }}>
            <Plus /> New service
          </Link>
        </Button>
      </div>
      {!!services.data?.length && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-9 pl-9" placeholder="Search services" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}

      {services.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
          {list.map((s) => (
            <ServiceCard
              key={s.id}
              ns={ns}
              service={s}
              cells={(cells.data ?? []).filter((c) => c.service === s.id)}
              latest={deployments.data?.items.find((d) => d.service === s.id)}
              tier={findTier(models.data, s.tier)?.tier}
              app={s.repo_url ? undefined : allRuntimes(models.data).find((r) => r.id === s.runtime)?.name}
              domain={info.data?.services_domain}
            />
          ))}
        </div>
      ) : (
        <EmptyState ns={ns} filtered={!!query} />
      )}
    </div>
  );
}

// A long host is cut off in the card; hovering it then shows the whole host.
function HostLink({ host }: { host: string }) {
  const text = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const cut = () => !!text.current && text.current.scrollWidth > text.current.clientWidth;
  return (
    <Tooltip open={open} onOpenChange={(o) => setOpen(o && cut())}>
      <TooltipTrigger asChild>
        <a href={`https://${host}`} target="_blank" rel="noreferrer" className="relative z-10 flex w-fit max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
          <span ref={text} className="truncate">{host}</span>
          <ExternalLink className="size-3 shrink-0" />
        </a>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start" className="max-w-sm font-mono break-all">
        {host}
      </TooltipContent>
    </Tooltip>
  );
}

function ServiceCard({ ns, service: s, cells, latest, tier, app, domain }: { ns: string; service: Service; cells: Cell[]; latest?: Deployment; tier?: Model["tiers"][number]; app?: string; domain?: string }) {
  const host = serviceHost(s, ns, domain);
  const repo = parseRepo(s.repo_url);
  const health = serviceHealth(s, cells, latest);
  const running = cells.filter((c) => c.desired_state === "running" && c.actual_state === "running").length;
  return (
    <Card className="group relative gap-0 py-0 transition-shadow hover:ring-foreground/25">
      <Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="absolute inset-0 z-0" aria-label={`Open ${s.name}`} />
      <CardHeader className="flex flex-row items-start gap-3 border-b px-4 py-4">
        <div className="flex size-9 shrink-0 items-center justify-center bg-muted text-muted-foreground">
          {s.type === "web" ? <Boxes className="size-4" /> : s.type === "private" ? <Lock className="size-4" /> : <Workflow className="size-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono font-medium">{s.name}</div>
          {host ? (
            <HostLink host={host} />
          ) : (
            <div className="text-xs text-muted-foreground">{s.type === "private" ? `Private · port ${s.port}` : "Worker · no public URL"}</div>
          )}
        </div>
        <StatusLabel health={health} className="text-xs" />
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4 py-4 text-sm">
        {latest?.expand?.release && !s.repo_url ? (
          // An application has no commit to show: just when it was last deployed.
          <div className="flex items-center gap-2 text-muted-foreground">
            <Rocket className="size-4 shrink-0" />
            <span className="truncate">{latest.kind === "env_change" ? "Environment changed" : "Deployed"}</span>
            <span className="ml-auto shrink-0 text-xs">{timeAgo(latest.created)}</span>
          </div>
        ) : latest?.expand?.release ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <GitCommitHorizontal className="size-4 shrink-0" />
            <span className="font-mono text-foreground">{shortSha(latest.expand.release.commit_sha) || "…"}</span>
            <span className="truncate">{latest.kind === "env_change" ? "Environment changed" : `Deployed ${latest.expand.release.ref}`}</span>
            <span className="ml-auto shrink-0 text-xs">{timeAgo(latest.created)}</span>
          </div>
        ) : (
          <div className="text-muted-foreground">Never deployed</div>
        )}
        {s.repo_url ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <GitBranch className="size-4 shrink-0" />
            <span className="truncate font-mono text-xs">
              {repo ? repo.path : s.repo_url} <span className="text-foreground">@{s.ref}</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Package className="size-4 shrink-0" />
            <span className="truncate text-xs">{app ?? "Application"}</span>
          </div>
        )}
        <div className="mt-1 flex gap-4 font-mono text-xs text-muted-foreground">
          <span>
            <span className="text-foreground tabular-nums">{running}</span>/{s.cell_count} cells
          </span>
          {tier && <span>{tier.name}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({ ns, filtered }: { ns: string; filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 border border-dashed px-6 py-20 text-center">
      <div className="brand-gradient flex size-12 items-center justify-center text-white">
        <Boxes className="size-6" />
      </div>
      <div>
        <h2 className="text-lg">{filtered ? "No matching services" : "Deploy your first service"}</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {filtered ? "Try another search." : "Connect a git repository to get a running service with its own URL, scaling and zero-downtime releases."}
        </p>
      </div>
      {!filtered && (
        <Button asChild>
          <Link to="/ns/$ns/new" params={{ ns }}>
            <Plus /> New service
          </Link>
        </Button>
      )}
    </div>
  );
}
