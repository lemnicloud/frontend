import { useNamespaceServices, useLatestDeployments, type LatestDeployment } from "@/hooks/use-namespace-services";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { useRef, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Boxes, ChevronDown, ChevronRight, ExternalLink, FileCode2, GitBranch, GitCommitHorizontal, Layers, Package, Plus, Search } from "lucide-react";
import { MissingRefNotice } from "@/components/service-branches";
import { availableCredits, pb, serviceHost, serviceURLHost, type Cell, type Namespace, type NamespaceUsage, type Model, type ModelRegion, type Service } from "@/lib/pb";
import { parseRepo, shortSha, timeAgo } from "@/lib/format";
import { serviceHealth, StatusLabel, type Health } from "@/components/status";
import { ServiceIcon } from "@/components/service-icon";
import { allRuntimes, findTier, RegionLabel, RegionName, useModels } from "@/components/service-controls";
import { EmptyPanel, PageHeader } from "@/components/console";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function useNamespace(slug: string) {
  return useQuery({
    queryKey: ["namespace", slug],
    queryFn: () => pb.collection("namespaces").getFirstListItem<Namespace>(pb.filter("slug = {:s}", { s: slug })),
    refetchInterval: 60_000,
  });
}

/** A namespace's limits and what it has allocated against them. */
export function useNamespaceUsage(nsId?: string) {
  return useQuery({
    queryKey: ["usage", nsId],
    enabled: !!nsId,
    queryFn: () => pb.send<NamespaceUsage>(`/api/namespaces/${nsId}/usage`, {}),
    refetchInterval: 60_000,
  });
}

export function ServicesPage() {
  const { ns } = useParams({ strict: false }) as { ns: string };
  const namespace = useNamespace(ns);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [type, setType] = useState("all");
  // Parents whose branches are folded away. Branches show by default.
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const nsId = namespace.data?.id;
  const live = { enabled: !!nsId, refetchInterval: 60_000 };
  const services = useNamespaceServices(nsId, true);
  const cells = useQuery({
    queryKey: ["cells", nsId],
    ...live,
    queryFn: () => pb.collection("cells").getFullList<Cell>({ filter: pb.filter("namespace = {:n}", { n: nsId }) }),
  });
  const deployments = useLatestDeployments(nsId, false, true);
  useRealtimeInvalidation([
    { collection: "services", topic: "*", fields: "id,namespace,parent", match: (record) => record.namespace === nsId, keys: [["services", nsId]] },
    { collection: "cells", topic: "*", fields: "id,service,namespace", match: (record) => record.namespace === nsId, keys: [["cells", nsId]], debounceMs: 2000 },
    { collection: "deployments", topic: "*", fields: "id,service,namespace", match: (record) => record.namespace === nsId, keys: [["deployments", nsId, "latest"]] },
  ], !!nsId);
  const models = useModels();
  // Regions are named on rows only when there is more than one to tell apart.

  const healthLoaded = cells.isSuccess && deployments.isSuccess && models.isSuccess;
  const rows = (services.data ?? []).map((s) => {
    const serviceCells = (cells.data ?? []).filter((c) => c.service === s.id);
    const latest = deployments.data?.find((d) => d.service === s.id);
    const placed = findTier(models.data, s.tier);
    const tier = placed?.tier;
    const region = placed?.model.region;
    const runtime = allRuntimes(models.data).find((r) => r.id === s.runtime);
    const health = serviceHealth(s, serviceCells, latest, availableCredits(namespace.data) < 0 && (tier?.credits_per_hour ?? 0) > 0);
    return { service: s, cells: serviceCells, latest, tier, region, runtime, health };
  });
  const search = query.trim().toLowerCase();
  const matches = (r: (typeof rows)[number]) =>
    [r.service.name, r.service.repo_url, r.service.source_filename, r.service.ref, r.runtime?.name].some((value) => value?.toLowerCase().includes(search)) &&
    (type === "all" || r.service.type === type) &&
    matchesFilter(r.health, filter);
  const list = rows.filter(matches);
  const filtered = !!search || filter !== "all" || type !== "all";
  // A tree: each parent, then its branches under it. A branch whose parent isn't listed (it
  // doesn't match the filters) still shows under it, so it's never cut off from its family.
  const byId = new Map(rows.map((r) => [r.service.id, r]));
  const branchesOf = new Map<string, typeof rows>();
  for (const r of rows) {
    const parent = r.service.parent;
    if (parent && byId.has(parent)) branchesOf.set(parent, [...(branchesOf.get(parent) ?? []), r]);
  }
  for (const kids of branchesOf.values()) kids.sort((a, b) => a.service.name.localeCompare(b.service.name));
  const tree: { row: (typeof rows)[number]; branch: boolean; hasBranches: number; last?: boolean }[] = [];
  for (const r of rows) {
    if (r.service.parent && byId.has(r.service.parent)) continue;
    const kids = (branchesOf.get(r.service.id) ?? []).filter(matches);
    if (!matches(r) && !kids.length) continue;
    tree.push({ row: r, branch: false, hasBranches: branchesOf.get(r.service.id)?.length ?? 0 });
    if (folded.has(r.service.id) && !filtered) continue;
    kids.forEach((k, i) => tree.push({ row: k, branch: true, hasBranches: 0, last: i === kids.length - 1 }));
  }
  const toggle = (id: string) => setFolded((f) => {
    const next = new Set(f);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
      <PageHeader title="Services" description="Applications, workers, and databases.">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild><Link to="/ns/$ns/new/template" params={{ ns }}><Layers />Use template</Link></Button>
          <Button asChild><Link to="/ns/$ns/new" params={{ ns }}><Plus />New service</Link></Button>
        </div>
      </PageHeader>
      {namespace.isError || services.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Services couldn’t be loaded.<Button size="sm" variant="outline" onClick={() => { void namespace.refetch(); void services.refetch(); }}>Retry</Button></div>
      ) : !nsId || services.isLoading ? (
        <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : services.data?.length ? (
        <>
          <div className="flex overflow-x-auto border bg-card sm:grid sm:grid-cols-6 sm:overflow-visible">
            {serviceFilters.map((item) => (
              <button key={item.id} type="button" aria-pressed={filter === item.id} disabled={item.id !== "all" && !healthLoaded} onClick={() => setFilter(item.id)} className={cn("relative flex w-[33%] min-w-[33%] shrink-0 flex-col justify-between gap-2 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 sm:w-auto sm:min-w-0 sm:p-5", filter === item.id && "bg-primary/5 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary")}>
                <span className="flex items-start gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground"><span className={cn("mt-1 size-1.5 shrink-0", item.tone)} aria-hidden />{item.label}</span>
                <span className="font-mono text-2xl tabular-nums">{item.id === "all" || healthLoaded ? rows.filter((r) => matchesFilter(r.health, item.id)).length : "—"}</span>
              </button>
            ))}
          </div>
          {(cells.isError || deployments.isError || models.isError) && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-3 text-sm">Some status details couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void cells.refetch(); void deployments.refetch(); void models.refetch(); }}>Retry</Button></div>}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-48 flex-1 sm:max-w-md"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search services" className="pl-9" placeholder="Search name, repository, or runtime…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
            <Select value={type} onValueChange={setType}><SelectTrigger className="w-40" aria-label="Service type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All types</SelectItem><SelectItem value="web">Web services</SelectItem><SelectItem value="private">Private services</SelectItem><SelectItem value="worker">Workers</SelectItem></SelectContent></Select>
            <span className="text-xs text-muted-foreground sm:ml-auto">{list.length} of {rows.length} services</span>
            {filtered && <Button variant="ghost" size="sm" onClick={() => { setQuery(""); setFilter("all"); setType("all"); }}>Clear filters</Button>}
          </div>
          {list.length ? <div className={listFrame}>
            <div aria-hidden="true" className={cn("hidden grid-cols-[minmax(0,1.3fr)_8rem_minmax(0,1fr)_7rem_9rem_10rem] gap-5 xl:grid", listHeader, "pr-12")}><span>Service</span><span>Status</span><span>Source / runtime</span><span>Cells / tier</span><span>Region</span><span>Latest activity</span></div>
            <ul className="divide-y">{tree.map(({ row, branch, hasBranches, last }) => <ServiceRow key={row.service.id} ns={ns} {...row} runtime={row.runtime?.name} healthLoaded={healthLoaded} cellsLoaded={cells.isSuccess} deploymentsLoaded={deployments.isSuccess} branch={branch} last={last} branches={hasBranches} folded={folded.has(row.service.id) && !filtered} onToggle={() => toggle(row.service.id)} />)}</ul>
          </div> : <EmptyState ns={ns} filtered />}
        </>
      ) : <EmptyState ns={ns} filtered={false} />}
    </div>
  );
}

type ServiceFilter = "all" | "ready" | "sleeping" | "deploying" | "attention" | "inactive";
const serviceFilters: { id: ServiceFilter; label: string; tone: string }[] = [
  { id: "all", label: "All services", tone: "bg-primary" },
  { id: "ready", label: "Ready", tone: "bg-success" },
  { id: "sleeping", label: "Sleeping", tone: "bg-muted-foreground/40" },
  { id: "deploying", label: "Deploying", tone: "bg-warning" },
  { id: "attention", label: "Needs attention", tone: "bg-destructive" },
  { id: "inactive", label: "Inactive", tone: "bg-muted-foreground" },
];
function matchesFilter(health: Health, filter: ServiceFilter) {
  if (filter === "all") return true;
  if (filter === "deploying") return health === "deploying" || health === "waking";
  if (filter === "attention") return health === "degraded" || health === "failed" || health === "unpaid";
  if (filter === "inactive") return health === "stopped" || health === "idle";
  return health === filter;
}

// A long host is cut off in the card; hovering it then shows the whole host.
export function HostLink({ host, href }: { host: string; href?: string }) {
  const text = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const cut = () => !!text.current && text.current.scrollWidth > text.current.clientWidth;
  return (
    <Tooltip open={open} onOpenChange={(o) => setOpen(o && cut())}>
      <TooltipTrigger asChild>
        <a href={href ?? `https://${host}`} target="_blank" rel="noreferrer" className="relative z-10 flex w-fit max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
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

function ServiceRow({ ns, service: s, cells, latest, tier, region, runtime, health, healthLoaded, cellsLoaded, deploymentsLoaded, branch, last, branches, folded, onToggle }: { ns: string; service: Service; cells: Cell[]; latest?: LatestDeployment; tier?: Model["tiers"][number]; region?: ModelRegion; runtime?: string; health: Health; healthLoaded: boolean; cellsLoaded: boolean; deploymentsLoaded: boolean; /** Listed under its parent. */ branch?: boolean; last?: boolean; /** How many branches it has. */ branches?: number; folded?: boolean; onToggle?: () => void }) {
  const host = serviceURLHost(s) || serviceHost(s, ns, region?.services_domain);
  const repo = parseRepo(s.repo_url);
  const running = cells.filter((c) => c.desired_state === "running" && c.actual_state === "running").length;
  return (
    // The name's link covers the row, so the whole row opens the service; the address link sits above it.
    <li className={cn("group relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-4 p-4 pr-11 transition-colors hover:bg-muted/20 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1.3fr)_8rem_minmax(0,1fr)_7rem_9rem_10rem] xl:py-5 xl:pr-12 xl:pl-5", branch && "border-t-0 bg-muted/10 pl-12 xl:pl-5")}>
      <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
        {branch && <span aria-hidden className={cn("absolute left-6 top-0 w-px bg-border xl:left-7", last ? "h-9 xl:h-1/2" : "h-full")} />}
        {branch && <span aria-hidden className="absolute left-6 top-9 h-px w-7 bg-border xl:top-1/2 xl:left-7" />}
        {branch ? (
          <span aria-hidden className="-ml-1 hidden size-6 shrink-0 xl:block" />
        ) : !!branches && (
          <button type="button" onClick={onToggle} aria-expanded={!folded} aria-label={folded ? `Show ${s.name}'s branches` : `Hide ${s.name}'s branches`} className="relative z-10 -ml-1 flex size-6 shrink-0 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {folded ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        )}
        {branch ? (
          <span className="flex size-10 shrink-0 items-center justify-center"><ServiceIcon service={s} className="size-8" /></span>
        ) : (
          <ServiceIcon service={s} className="size-10" />
        )}
        <div className="min-w-0"><Link to="/ns/$ns/services/$service" params={{ ns, service: s.name }} className="block truncate font-mono text-sm font-medium group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{s.name}</Link><div className="mt-1">{host ? <HostLink host={host} /> : <p className="text-xs text-muted-foreground">{s.type === "private" ? `Private · port ${s.port}` : s.type === "web" ? "Web service" : "Background worker"}</p>}</div></div>
      </div>
      <div className="xl:col-auto">{healthLoaded ? <StatusLabel health={health} className="text-xs" /> : <span className="text-xs text-muted-foreground">Status unavailable</span>}</div>
      <div className="col-span-2 min-w-0 sm:col-span-1 xl:col-auto">
        <div className="flex min-w-0 items-center gap-1.5 text-xs">{s.repo_url ? <GitBranch className="size-3.5 shrink-0 text-muted-foreground" /> : s.source_filename ? <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" /> : <Package className="size-3.5 shrink-0 text-muted-foreground" />}<span className="truncate font-mono" title={s.repo_url || s.source_filename || runtime}>{s.repo_url ? repo?.path || s.repo_url : s.source_filename || runtime || "Application"}</span></div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{s.repo_url ? `${s.ref || "Default branch"} · ${runtime || "Runtime unavailable"}` : runtime || "Runtime unavailable"}</p>
        {s.repo_url && <MissingRefNotice service={s} className="mt-1 flex items-center gap-1.5 text-xs text-warning" />}
        {!!branches && folded && <p className="mt-1 text-xs text-muted-foreground">{branches} {branches === 1 ? "branch" : "branches"} hidden</p>}
      </div>
      <div className="min-w-0"><p className="font-mono text-xs">{s.ondemand ? "On-demand" : <>{cellsLoaded ? running : "—"}<span className="text-muted-foreground">/{s.cell_count} cells</span></>}</p><p className="mt-1 text-xs text-muted-foreground">{tier?.name || "Tier unavailable"}</p></div>
      <div className="min-w-0 text-xs">{region ? <RegionLabel region={region} className="max-w-full" /> : s.region_name ? <RegionName name={s.region_name} className="max-w-full" /> : <span className="text-muted-foreground">—</span>}</div>
      <div className="min-w-0 text-right sm:text-left">
        {latest ? <><p className="flex items-center justify-end gap-1.5 text-xs sm:justify-start">{s.repo_url && latest.commit_sha ? <><GitCommitHorizontal className="size-3.5 text-muted-foreground" /><span className="font-mono">{shortSha(latest.commit_sha)}</span></> : <><Activity className="size-3.5 text-muted-foreground" /><span>{latest.kind === "env_change" ? "Env change" : "Deployment"}</span></>}</p><p className="mt-1 text-xs text-muted-foreground">{timeAgo(latest.created)}</p></> : <p className="text-xs text-muted-foreground">{deploymentsLoaded ? "No recent activity" : "Activity unavailable"}</p>}
      </div>
      <ChevronRight aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground xl:right-5" />
    </li>
  );
}

function EmptyState({ ns, filtered }: { ns: string; filtered: boolean }) {
  return (
    <EmptyPanel
      icon={Boxes}
      title={filtered ? "No matching services" : "Deploy your first service"}
      description={filtered ? "Try another search or clear your filters." : "Connect a Git repository, write a source file, or launch an application to get started."}
    >
      {!filtered && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/ns/$ns/new/template" params={{ ns }}>
              <Layers /> Use template
            </Link>
          </Button>
          <Button asChild>
            <Link to="/ns/$ns/new" params={{ ns }}>
              <Plus /> New service
            </Link>
          </Button>
        </div>
      )}
    </EmptyPanel>
  );
}
