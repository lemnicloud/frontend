import { useState, type ReactNode } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Boxes, CalendarClock, Coins, GitCommitHorizontal, Globe, HardDrive, History, Plus, Rocket, Route, type LucideIcon } from "lucide-react";
import { useNamespaceServices, useLatestDeployments, type LatestDeployment } from "@/hooks/use-namespace-services";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { availableCredits, pb, type ActivityPageResult, type Cell, type Service, type Volume } from "@/lib/pb";
import { formatCpu, formatMemory, formatStorage, shortSha, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { healthLabel, serviceHealth, type Health } from "@/components/status";
import { ServiceIcon } from "@/components/service-icon";
import { findTier, useModels, usePlatformInfo } from "@/components/service-controls";
import { runwayLabel, useCredits } from "@/components/credits";
import { Money, PageHeader, SectionLabel } from "@/components/console";
import { formatStored } from "@/components/volume-meter";
import { HORIZON_PATHS, HORIZON_W, HORIZON_H } from "@/components/pixel-horizon";
import { PixelMascot, PixelPuff } from "@/components/pixel-scene";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { usePages, usePagesRealtime, pageStatus } from "@/pages/Pages";
import { useVolumes, useVolumesRealtime } from "@/pages/Volumes";
import { actionLabel } from "@/pages/Activity";
import { scheduleDate, scheduledExportsCost, useScheduledJobs, useScheduleRealtime } from "@/lib/scheduled-jobs";

const attentionHealth: Health[] = ["degraded", "failed", "unpaid"];
const deployStatus: Record<string, string> = { succeeded: "Ready", failed: "Failed", pending: "Queued", checking_out: "Checking out", building: "Building", rolling_out: "Rolling out" };

const activityIcons: Record<string, LucideIcon> = {
  deployment: Rocket, service: Boxes, scheduled_job: CalendarClock, route: Route,
  page: Globe, volume: HardDrive, snapshot: HardDrive, credits: Coins,
};

/** The namespace's front page: what's running, what needs a look, and what changed. */
export function NamespaceOverviewPage() {
  const { ns } = useParams({ strict: false }) as { ns: string };
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const services = useNamespaceServices(nsId, true);
  const cells = useQuery({ queryKey: ["cells", nsId], enabled: !!nsId, refetchInterval: 60_000, queryFn: () => pb.collection("cells").getFullList<Cell>({ filter: pb.filter("namespace = {:n}", { n: nsId }) }) });
  const deployments = useLatestDeployments(nsId, false, true);
  const models = useModels();
  const pages = usePages(nsId);
  const volumes = useVolumes(nsId);
  const jobs = useScheduledJobs(nsId);
  const usage = useNamespaceUsage(nsId);
  const credits = useCredits(ns);
  const info = usePlatformInfo();
  const [now] = useState(() => new Date());
  const activity = useQuery({ queryKey: ["namespace-activity", nsId, "overview"], enabled: !!nsId, refetchInterval: 30_000, queryFn: () => pb.send<ActivityPageResult>(`/api/namespaces/${nsId}/activity`, { method: "GET", query: { limit: 8 } }) });
  usePagesRealtime(nsId);
  useVolumesRealtime(nsId);
  useScheduleRealtime(nsId);
  useRealtimeInvalidation([
    { collection: "services", topic: "*", fields: "id,namespace,parent", match: (record) => record.namespace === nsId, keys: [["services", nsId]] },
    { collection: "cells", topic: "*", fields: "id,service,namespace", match: (record) => record.namespace === nsId, keys: [["cells", nsId]], debounceMs: 2000 },
    { collection: "deployments", topic: "*", fields: "id,service,namespace", match: (record) => record.namespace === nsId, keys: [["deployments", nsId, "latest"]] },
  ], !!nsId);

  if (namespace.isError) return <div className="p-4 sm:p-6"><div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">This namespace couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void namespace.refetch()}>Retry</Button></div></div>;
  const loading = !nsId || services.isPending || pages.isPending || volumes.isPending;

  const healthPending = cells.isPending || deployments.isPending || models.isPending;
  const healthLoaded = cells.isSuccess && deployments.isSuccess && models.isSuccess;
  const unpaid = availableCredits(namespace.data) < 0;
  const rows = (services.data ?? []).map((s) => {
    const latest = deployments.data?.find((d) => d.service === s.id);
    const tier = findTier(models.data, s.tier)?.tier;
    return { service: s, latest, tier, health: serviceHealth(s, (cells.data ?? []).filter((c) => c.service === s.id), latest, unpaid && (tier?.credits_per_hour ?? 0) > 0) };
  });
  const liveVolumes = (volumes.data ?? []).filter((v) => v.desired_state !== "deleted");
  const empty = services.isSuccess && pages.isSuccess && volumes.isSuccess && !rows.length && !pages.data?.length && !liveVolumes.length;

  const attention: { icon: LucideIcon; tone: "warning" | "destructive"; title: string; detail: string; link: ReactNode }[] = [];
  if (credits.loaded && credits.state !== "ok") attention.push({ icon: Coins, tone: credits.state === "out" ? "destructive" : "warning", title: credits.state === "out" ? "Balance below zero" : "Balance running low", detail: runwayLabel(credits), link: <Link to="/ns/$ns/settings" params={{ ns }}>Billing</Link> });
  if (healthLoaded) for (const r of rows.filter((r) => attentionHealth.includes(r.health))) attention.push({ icon: Boxes, tone: "destructive", title: r.service.name, detail: r.health === "unpaid" ? "Stopped until the balance is above zero" : r.health === "failed" ? "The latest deployment failed" : "Some cells aren’t healthy", link: <Link to="/ns/$ns/services/$service" params={{ ns, service: r.service.name }}>Open service</Link> });
  for (const p of (pages.data ?? []).filter((p) => p.status !== "ready" && p.status !== "disabled")) attention.push({ icon: Globe, tone: "warning", title: p.name, detail: p.status_reason || pageStatus[p.status].label, link: <Link to="/ns/$ns/pages/$page" params={{ ns, page: p.name }}>Open page</Link> });
  for (const v of liveVolumes.filter((v) => v.size_mb > 0 && (v.used_bytes ?? 0) >= v.size_mb * 1048576 * 0.9)) attention.push({ icon: HardDrive, tone: (v.used_bytes ?? 0) >= v.size_mb * 1048576 ? "destructive" : "warning", title: v.name, detail: `${formatStored(v.used_bytes ?? 0)} of ${formatStorage(v.size_mb)} used`, link: <Link to="/ns/$ns/storage/$volume/settings" params={{ ns, volume: v.name }}>Resize</Link> });
  for (const j of (jobs.data ?? []).filter((j) => j.enabled && (j.last_status === "failed" || j.maintenance_error))) attention.push({ icon: CalendarClock, tone: "warning", title: j.name, detail: j.maintenance_error || j.last_error || "The last run failed", link: <Link to="/ns/$ns/cron/$job" params={{ ns, job: j.id }}>Open schedule</Link> });

  const counts = {
    attention: healthLoaded ? rows.filter((r) => attentionHealth.includes(r.health)).length : 0,
    running: healthLoaded ? rows.filter((r) => r.health === "ready").length : 0,
    sleeping: healthLoaded ? rows.filter((r) => r.health === "sleeping").length : 0,
    pagesServing: (pages.data ?? []).filter((p) => p.status === "ready").length,
  };
  const exportsPerMonth = scheduledExportsCost(jobs.data ?? [], liveVolumes, info.data?.export_per_mb ?? 0, now);
  const stored = liveVolumes.reduce((sum, v) => sum + (v.used_bytes ?? 0), 0);
  const costs = [
    { label: "Compute", amount: (credits.perHour - credits.storagePerHour) * 720, color: "bg-primary" },
    { label: "Storage", amount: credits.storagePerHour * 720, color: "bg-brand-turquoise" },
    { label: "Exports", amount: exportsPerMonth, color: "bg-primary/35" },
  ];
  const monthly = credits.perHour * 720 + exportsPerMonth;
  const visibleServices = healthLoaded
    ? [...rows].sort((a, b) => Number(attentionHealth.includes(b.health)) - Number(attentionHealth.includes(a.health)))
    : rows;

  return (
    <div className="flex min-w-0 w-full flex-col gap-5 p-4 sm:p-6">
      {loading ? <Skeleton className="h-56" /> : empty ? (
        <>
          <PageHeader title="Overview" description={ns} />
          <GettingStarted ns={ns} />
        </>
      ) : (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <section className="flex min-w-0 flex-col border bg-card">
              <div className="relative isolate flex flex-1 flex-col items-start justify-center overflow-hidden bg-linear-to-r from-card via-primary/5 to-primary/15 p-5 sm:p-6">
                <NamespaceSky attention={attention.length > 0} />
                <SectionLabel>Overview</SectionLabel>
                <h1 className="mt-1 max-w-full truncate font-mono text-3xl font-medium tracking-tight sm:max-w-[65%] sm:text-4xl">{ns}</h1>
                <Button asChild size="sm" className="mt-5"><Link to="/ns/$ns/new" params={{ ns }}><Plus />New service</Link></Button>
              </div>
              <div className="grid divide-y border-t sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <SummaryLink to="/ns/$ns/services" ns={ns} label="Services" value={services.isError ? "—" : String(rows.length)}
                  detail={services.isError ? "Unavailable" : healthPending ? "Checking status…" : !healthLoaded ? "Status unavailable" : [`${counts.running} running`, counts.sleeping && `${counts.sleeping} sleeping`, counts.attention && `${counts.attention} need attention`].filter(Boolean).join(" · ")} />
                <SummaryLink to="/ns/$ns/pages" ns={ns} label="Pages" value={pages.isError ? "—" : String(pages.data?.length ?? 0)} detail={pages.isError ? "Unavailable" : pages.data?.length ? `${counts.pagesServing} serving` : "No sites yet"} />
                <SummaryLink to="/ns/$ns/storage" ns={ns} label="Stored" value={volumes.isError ? "—" : formatStored(stored)} detail={volumes.isError ? "Unavailable" : `${liveVolumes.length} ${liveVolumes.length === 1 ? "volume" : "volumes"}`} />
              </div>
            </section>

            <Panel icon={Coins} title="Balance" more={<Link to="/ns/$ns/settings" params={{ ns }}>Billing</Link>}>
              <div className="p-5">
                <Money amount={credits.balance} className="text-3xl tracking-tight" />
                <p className={cn("mt-1 text-xs", credits.state === "ok" ? "text-muted-foreground" : "text-warning")}>{usage.data ? runwayLabel(credits) : "—"}</p>
                {usage.isError || info.isError || jobs.isError || volumes.isError ? <p className="mt-5 text-xs text-muted-foreground">Cost estimate unavailable.</p> : !usage.data || !info.data || jobs.isPending ? <Skeleton className="mt-5 h-20" /> : (
                  <>
                    <div className="mt-5 flex items-baseline justify-between gap-2 text-sm">
                      <span>Estimated monthly cost</span><Money amount={monthly} className="font-medium" />
                    </div>
                    <div aria-hidden className="mt-2 flex h-2 bg-muted">
                      {monthly > 0 && costs.map((part) => <span key={part.label} className={part.color} style={{ width: `${100 * part.amount / monthly}%` }} />)}
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      {costs.map((part) => (
                        <div key={part.label}>
                          <dt className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className={cn("h-2.5 w-1", part.color)} />{part.label}</dt>
                          <dd className="mt-1"><Money amount={part.amount} /></dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
              </div>
            </Panel>
          </div>

          {attention.length > 0 && (
            <section className="min-w-0 border bg-card">
              <div className="flex items-center gap-2 border-b px-4 py-3 sm:px-5"><AlertTriangle className="size-4 text-warning" /><h2 className="text-sm font-medium">Needs attention</h2><span className="text-xs text-muted-foreground">{attention.length}</span></div>
              <ul className="divide-y">
                {attention.map((item, index) => (
                  <li key={index} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                    <item.icon className={cn("size-4 shrink-0", item.tone === "destructive" ? "text-destructive" : "text-warning")} aria-hidden />
                    <span className="min-w-0 font-mono text-sm">{item.title}</span>
                    <span className="min-w-0 flex-1 text-sm text-muted-foreground">{item.detail}</span>
                    <span className="text-xs font-medium [&_a]:hover:underline">{item.link} →</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="flex min-w-0 flex-col gap-5">
              <Tabs defaultValue="services" className="min-w-0 gap-0 border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-4">
                  <TabsList variant="line" aria-label="Service overview">
                    <TabsTrigger value="services" className="after:bg-primary"><Boxes />Services</TabsTrigger>
                    <TabsTrigger value="deployments" className="after:bg-primary"><Rocket />Deployments</TabsTrigger>
                  </TabsList>
                  <Link to="/ns/$ns/services" params={{ ns }} className="px-1 text-xs font-medium hover:underline">All services →</Link>
                </div>
                <TabsContent value="services">
                  {services.isError ? <p className="p-5 text-sm">Services unavailable.</p> : !rows.length ? <p className="p-5 text-sm text-muted-foreground">No services yet.</p> : (
                    <ul className="divide-y">
                      {visibleServices.slice(0, 5).map(({ service, health, tier }) => (
                        <li key={service.id}>
                          <Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5">
                            <ServiceIcon service={service} className="size-9" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono text-sm group-hover:underline">{service.name}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                <span className="capitalize">{service.type}</span> · {service.ondemand ? "On demand" : `${service.cell_count} ${service.cell_count === 1 ? "cell" : "cells"}`}
                              </p>
                            </div>
                            {tier && <div className="hidden text-right font-mono text-xs text-muted-foreground sm:block">
                              <p>{formatCpu(tier.cpu)}</p><p className="mt-0.5">{formatMemory(tier.memory_mb)} / cell</p>
                            </div>}
                            <span className={cn("text-right text-xs font-medium sm:w-24", healthLoaded && attentionHealth.includes(health) && "text-destructive")}>{healthLoaded ? healthLabel(health) : "—"}</span>
                            <ArrowRight aria-hidden className="size-3.5 text-muted-foreground group-hover:text-primary" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
                <TabsContent value="deployments">
                  {deployments.isError || services.isError ? <p className="p-5 text-sm">Deployments unavailable.</p> : deployments.isPending ? <Skeleton className="h-32" /> : <Deployments ns={ns} rows={rows} />}
                </TabsContent>
              </Tabs>
              <Panel icon={History} title="Recent activity" more={<Link to="/ns/$ns/activity" params={{ ns }}>All activity</Link>}>
                {activity.isError ? <p className="p-4 text-sm text-muted-foreground">Activity couldn’t be loaded.</p> : activity.isPending ? <Skeleton className="h-40" /> : activity.data.items.length ? (
                  <ul className="px-4 py-2 sm:px-5">
                    {activity.data.items.map((event) => {
                      const EventIcon = activityIcons[event.action.split(".")[0]] ?? History;
                      return (
                        <li key={event.id} className="relative flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 pl-7 text-sm before:absolute before:inset-y-0 before:left-2 before:w-px before:bg-border first:before:top-5 last:before:bottom-auto last:before:h-5">
                          <EventIcon aria-hidden className={cn("absolute top-3 left-0 size-4 bg-card ring-4 ring-card", event.result === "failed" ? "text-destructive" : "text-muted-foreground")} />
                          <span className="min-w-0">{actionLabel(event.action)}</span>
                          {event.resource_name && <span className="min-w-0 truncate bg-muted/60 px-1.5 font-mono text-xs">{event.resource_name}</span>}
                          {event.result === "failed" && <span className="text-xs text-destructive">Failed</span>}
                          <span className="min-w-0 truncate text-xs text-muted-foreground sm:ml-auto">{event.actor_label || event.actor_kind} · {timeAgo(event.created)}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="p-4 text-sm text-muted-foreground sm:px-5">Changes will appear here as they happen.</p>}
              </Panel>
            </div>

            <aside className="flex min-w-0 flex-col gap-5">
              <Panel icon={Boxes} title="Limits" more={<Link to="/ns/$ns/settings" params={{ ns }}>Details</Link>}>
                {usage.isError ? <p className="p-5 text-sm">Limits unavailable.</p> : !usage.data ? <Skeleton className="m-4 h-32" /> : (
                  <div className="grid gap-4 p-4 sm:p-5">
                    <Meter label="CPU" used={usage.data.used.cpu} limit={usage.data.limits.cpu} format={formatCpu} />
                    <Meter label="Memory" used={usage.data.used.memory_mb} limit={usage.data.limits.memory_mb} format={formatMemory} />
                    <Meter label="Volumes" used={usage.data.used.storage_mb} limit={usage.data.limits.storage_mb} format={formatStorage} />
                    <Meter label="Pages" used={usage.data.used.pages} limit={usage.data.limits.pages} format={String} />
                    <Meter label="Networks" used={usage.data.used.networks} limit={usage.data.limits.networks} format={String} />
                    <Meter label="Repository & build cache" used={usage.data.used.repo_mb} limit={usage.data.limits.limit_repo_mb} format={formatStorage} />
                  </div>
                )}
              </Panel>

              <Panel icon={CalendarClock} title="Upcoming jobs" more={<Link to="/ns/$ns/cron" params={{ ns }}>Scheduled jobs</Link>}>
                {jobs.isError ? <p className="p-5 text-sm">Upcoming jobs unavailable.</p> : <UpcomingJobs ns={ns} jobs={jobs.data} volumes={liveVolumes} loading={jobs.isPending} />}
              </Panel>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function NamespaceSky({ attention }: { attention: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <PixelPuff className="absolute top-6 right-[32%] hidden w-9 text-primary/20 sm:block" />
      <PixelPuff className="absolute top-10 right-[4%] w-7 text-primary/25" />
      <svg viewBox={`0 0 ${HORIZON_W} ${HORIZON_H}`} shapeRendering="crispEdges" className="absolute right-0 bottom-0 w-[36rem] max-w-none fill-primary [mask-image:linear-gradient(to_left,black,transparent)]">
        <path d={HORIZON_PATHS.back} opacity=".16" />
        <path d={HORIZON_PATHS.front} opacity=".24" />
        <path d={HORIZON_PATHS.rim} opacity=".45" />
      </svg>
      <PixelMascot pose={attention ? "rain" : "plain"} className="absolute right-[11%] bottom-6 hidden h-28 w-auto sm:block" />
    </div>
  );
}

function SummaryLink({ to, ns, label, value, detail }: {
  to: "/ns/$ns/services" | "/ns/$ns/pages" | "/ns/$ns/storage";
  ns: string; label: string; value: string; detail: string;
}) {
  return (
    <Link to={to} params={{ ns }} className="group grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 px-5 py-3 hover:bg-muted/40 sm:grid-cols-1 sm:py-4">
      <SectionLabel className="flex items-center gap-2">{label}<ArrowRight aria-hidden className="size-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" /></SectionLabel>
      <span className="row-span-2 font-mono text-xl tracking-tight tabular-nums sm:row-span-1">{value}</span>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </Link>
  );
}

function Panel({ icon: Icon, title, more, children }: { icon: LucideIcon; title: string; more?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 border bg-card">
      <div className="flex items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-medium"><Icon className="size-4 text-primary" />{title}</h2>
        {more && <span className="text-xs font-medium [&_a]:hover:underline">{more} →</span>}
      </div>
      {children}
    </section>
  );
}

function Deployments({ ns, rows }: { ns: string; rows: { service: Service; latest?: LatestDeployment }[] }) {
  const recent = rows.filter((r) => r.latest).sort((a, b) => b.latest!.created.localeCompare(a.latest!.created)).slice(0, 5);
  if (!recent.length) return <p className="p-4 text-sm text-muted-foreground sm:px-5">No deployments yet.</p>;
  return (
    <ul className="divide-y">
      {recent.map(({ service, latest }) => (
        <li key={service.id} className="relative flex min-w-0 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/20 sm:px-5">
          <ServiceIcon service={service} className="size-8" />
          <div className="min-w-0 flex-1">
            <Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="block truncate font-mono text-sm after:absolute after:inset-0 hover:underline">{service.name}</Link>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">{service.repo_url && latest!.commit_sha ? <><GitCommitHorizontal className="size-3.5" /><span className="font-mono">{shortSha(latest!.commit_sha)}</span></> : latest!.kind === "env_change" ? "Environment change" : "Deployment"}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
            <span className={cn("text-xs font-medium", latest!.status === "failed" ? "text-destructive" : latest!.status === "succeeded" ? "text-muted-foreground" : "text-primary")}>
              {deployStatus[latest!.status] ?? latest!.status}
            </span>
            <span className="text-right text-xs whitespace-nowrap text-muted-foreground sm:w-24">{timeAgo(latest!.created)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function UpcomingJobs({ ns, jobs, volumes, loading }: { ns: string; jobs?: { id: string; name: string; enabled: boolean; next_run: string; target_id: string; kind: string }[]; volumes: Volume[]; loading: boolean }) {
  if (loading) return <Skeleton className="m-4 h-20" />;
  const next = (jobs ?? []).filter((j) => j.enabled && j.next_run).sort((a, b) => a.next_run.localeCompare(b.next_run)).slice(0, 3);
  if (!next.length) return <p className="p-4 text-sm text-muted-foreground sm:px-5">No scheduled runs. <Link to="/ns/$ns/cron/new" params={{ ns }} className="text-foreground underline underline-offset-4">Schedule snapshots</Link></p>;
  return (
    <ul className="divide-y">
      {next.map((j) => (
        <li key={j.id} className="relative px-4 py-3 transition-colors hover:bg-muted/20 sm:px-5">
          <Link to="/ns/$ns/cron/$job" params={{ ns, job: j.id }} className="block truncate text-sm after:absolute after:inset-0 hover:underline">{j.name}</Link>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{scheduleDate(j.next_run)} · {volumes.find((v) => v.id === j.target_id)?.name ?? "Volume"}</p>
        </li>
      ))}
    </ul>
  );
}

function Meter({ label, used, limit, format }: { label: string; used: number; limit?: number; format: (n: number) => string }) {
  const share = limit ? Math.min(1, used / limit) : 0;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span>{label}</span>
        <span className="font-mono text-muted-foreground">{limit === undefined ? `${format(used)} · No limit` : `${format(used)} of ${format(limit)}`}</span>
      </div>
      {limit !== undefined && <div className="h-1 bg-muted" aria-hidden><div className={cn("h-full", used > limit ? "bg-destructive" : share >= 0.9 ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} /></div>}
    </div>
  );
}

/** An empty namespace gets three ways in instead of empty panels. */
function GettingStarted({ ns }: { ns: string }) {
  const items = [
    { icon: Boxes, title: "Deploy a service", description: "Run an app from a Git repository, a single source file, or a ready-made application.", to: "/ns/$ns/new" as const, action: "New service" },
    { icon: Globe, title: "Publish a static site", description: "Serve a build from a public volume at its own address, with clean URLs and single-page app routing.", to: "/ns/$ns/pages/new" as const, action: "New page" },
    { icon: HardDrive, title: "Create a volume", description: "Persistent storage for services, reachable over S3, with snapshots and scheduled backups.", to: "/ns/$ns/storage" as const, action: "Go to storage" },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {items.map((item) => (
        <Link key={item.title} to={item.to} params={{ ns }} className="group flex flex-col gap-4 border bg-card p-5 transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-ring">
          <IconTile icon={item.icon} />
          <div>
            <SectionLabel as="h2">{item.title}</SectionLabel>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
          </div>
          <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium group-hover:text-primary">{item.action}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>
        </Link>
      ))}
    </div>
  );
}
