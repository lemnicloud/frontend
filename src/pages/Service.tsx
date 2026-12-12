import { DocsLink } from "@/components/docs-link";
import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowLeft, CircleAlert, LayoutDashboard, Settings2, SlidersHorizontal, Box, ChevronDown, HardDrive, MoreHorizontal, Network as NetworkIcon, SearchX, Terminal, ExternalLink, FileCode2, GitBranch, GitCommitHorizontal, Globe, Loader2, Lock, RefreshCw, Rocket, Trash2, Workflow } from "lucide-react";
import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";
import { toast } from "sonner";
import { ClientResponseError } from "pocketbase";
import { cn } from "@/lib/utils";
import { availableCredits, pb, currentUser, type MemberInfo, type Cell, type Deployment, type ServiceTrafficConfigs, type EnvVar, type Service, type Volume } from "@/lib/pb";
import { RepositorySource } from "@/components/git-credentials";
import { GitHubMark } from "@/components/github-mark";
import { GitHubSource } from "@/components/github-source";
import { SourceProviderCards } from "@/components/source-provider";
import { useGitHubConnections, type GitHubSelection } from "@/lib/github";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { formatCpu, formatMemory, parseRepo, shortSha, timeAgo } from "@/lib/format";
import { CellState, DeploymentState, serviceHealth, StatusLabel } from "@/components/status";
import { allRuntimes, applyRequired, BuildVariables, CellStepper, CountryFlag, EnvReference, EnvEditor, envDirty, envPayloadKeeping, findTier, Metric, ModelPicker, NetworkSelect, networkInRegion, RuntimeIcon, TierLimits, TierSlider, tierFits, useModels, usePlatformInfo, useRegions, useServiceHost, useServiceRegion, type CellCount, type EnvRow } from "@/components/service-controls";
import { ActionHint, EmptyPanel, HostLine } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { privateName, useNetworks } from "@/pages/Networks";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { formatRepoBytes } from "@/pages/Repositories";
import { AttachVolume, DetachVolume, useVolumes, VolumeState, volumeUsage } from "@/pages/Volumes";
import { ServiceOperations, ServicePostInstall } from "@/components/service-operations";
import { ServiceShell } from "@/components/service-shell";
import { ServiceMonitoring } from "@/components/service-monitoring";
import { PortsCard } from "@/components/service-ports";
import { RoutesCard } from "@/components/service-routes";
import { WebhookCard } from "@/components/service-webhook";
import { ServiceIcon } from "@/components/service-icon";
import { CustomDomainLinks } from "@/components/service-domains";
import { LazyCodeEditor } from "@/components/lazy-code-editor";
import { LazyCodeDiff } from "@/components/lazy-code-diff";

import { ServiceDomains } from "@/components/service-domains";
import { BranchesCard, BranchOf, MissingRefNotice, useBranches } from "@/components/service-branches";
import { ChangeRuntimeDialog, ServiceRuntime } from "@/components/change-runtime";

// Realtime refreshes the page on changes; this is only the fallback for a dropped stream.
const slowPoll = 60_000;
type SourceDraft = { filename: string; code: string; savedAt: string };

function readSourceDraft(key: string): SourceDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && typeof value.filename === "string" && typeof value.code === "string" && typeof value.savedAt === "string" ? value : null;
  } catch {
    return null;
  }
}

function removeSourceDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* Storage may be unavailable in a private context. */ }
}

function writeSourceDraft(key: string, value: SourceDraft) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The editor remains usable without draft storage. */ }
}

const serviceTabs = ["overview", "monitoring", "deployments", "environment", "actions", "shell", "domains", "traffic", "settings"] as const;
const tabLabel: Record<(typeof serviceTabs)[number], string> = {
  overview: "Overview",
  domains: "Custom Domains",
  traffic: "Traffic",
  monitoring: "Logs & Monitoring",
  deployments: "Deployments",
  environment: "Environment",
  actions: "Actions",
  shell: "Shell",
  settings: "Settings",
};

const tabIcon = { overview: LayoutDashboard, monitoring: Activity, deployments: Rocket, environment: SlidersHorizontal, actions: Workflow, shell: Terminal, domains: Globe, traffic: NetworkIcon, settings: Settings2 };

export function ServicePage() {
  const { ns, service: name, tab: tabParam } = useParams({ strict: false }) as { ns: string; service: string; tab?: string };
  const navigate = useNavigate();
  const namespace = useNamespace(ns);
  const svc = useQuery({
    queryKey: ["service", ns, name],
    enabled: !!namespace.data,
    refetchInterval: slowPoll,
    queryFn: () => pb.collection("services").getFirstListItem<Service>(pb.filter("name = {:n} && namespace = {:id}", { n: name, id: namespace.data!.id }), { expand: "release" }),
  });
  const id = svc.data?.id;
  const cells = useQuery({
    queryKey: ["cells", "service", id],
    enabled: !!id,
    refetchInterval: slowPoll,
    queryFn: () => pb.collection("cells").getFullList<Cell>({ filter: pb.filter("service = {:s}", { s: id }), sort: "slot,-created", expand: "release" }),
  });
  const deployments = useQuery({
    queryKey: ["deployments", "service", id],
    enabled: !!id,
    refetchInterval: slowPoll,
    queryFn: () => pb.collection("deployments").getList<Deployment>(1, 30, { filter: pb.filter("service = {:s}", { s: id }), sort: "-created", expand: "release" }),
  });
  useRealtimeInvalidation([
    {
      collection: "services",
      topic: id ?? "",
      fields: "id,namespace,parent",
      match: (record) => record.id === id,
      keys: [["service", ns, name], ...(svc.data?.parent ? [["service", "store", svc.data.parent]] : [])],
    },
    {
      collection: "services",
      topic: "*",
      fields: "id,namespace,parent",
      match: (record) => record.parent === id,
      keys: [["branches", id]],
    },
    {
      collection: "cells",
      topic: "*",
      fields: "id,service,namespace",
      match: (record) => record.service === id,
      keys: [["cells", "service", id]],
      debounceMs: 2000,
    },
    {
      collection: "deployments",
      topic: "*",
      fields: "id,service,namespace",
      match: (record) => record.service === id,
      keys: [["deployments", "service", id], ["service", ns, name]],
    },
    {
      collection: "domains",
      topic: "*",
      fields: "id,service,namespace",
      match: (record) => record.service === id,
      keys: [["domains", "service", id]],
    },
    {
      collection: "volumes",
      topic: "*",
      fields: "id,namespace",
      match: (record) => record.namespace === svc.data?.namespace,
      keys: [["volumes", svc.data?.namespace]],
      debounceMs: 2000,
    },
  ], !!id);
  const info = usePlatformInfo();
  const models = useModels();
  const networks = useNetworks(svc.data?.namespace);
  const region = useServiceRegion(svc.data);
  const host = useServiceHost(svc.data, ns);
  const requested = tabParam === "manage" ? "actions" : tabParam ?? "overview";
  useEffect(() => { if (tabParam === "manage") void navigate({ to: "/ns/$ns/services/$service/$tab", params: { ns, service: name, tab: "actions" }, replace: true }); }, [tabParam, ns, name, navigate]);

  useEffect(() => {
    if (!svc.data || !info.isFetched || !models.isFetched) return;
    const runtimeOk = allRuntimes(models.data).some((r) => r.id === svc.data.runtime && r.shell);
    const ok = ((requested === "domains" || requested === "traffic") && svc.data.type === "web") || requested === "overview" || requested === "deployments" || requested === "environment" || requested === "settings" || requested === "actions" || (requested === "monitoring" && !!info.data?.monitoring_url) || (requested === "shell" && runtimeOk);
    if (!ok) navigate({ to: "/ns/$ns/services/$service", params: { ns, service: name }, replace: true });
  }, [svc.data, info.isFetched, info.data?.monitoring_url, models.isFetched, models.data, requested, ns, name, navigate]);

  if (namespace.isError) {
    const missing = namespace.error instanceof ClientResponseError && namespace.error.status === 404;
    return <div className="p-4 sm:p-6">
      <EmptyPanel
        icon={missing ? SearchX : CircleAlert}
        title={missing ? "Namespace not found" : "Namespace couldn’t be loaded"}
        description={missing ? "It may have been deleted, or you don’t have access to it." : "The console couldn’t read this namespace. Try again."}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {!missing && <Button variant="outline" onClick={() => void namespace.refetch()}><RefreshCw />Retry</Button>}
          <Button asChild><a href="/app/">Open console</a></Button>
        </div>
      </EmptyPanel>
    </div>;
  }
  if (svc.isError) {
    const missing = svc.error instanceof ClientResponseError && svc.error.status === 404;
    return <div className="p-4 sm:p-6">
      <EmptyPanel
        icon={missing ? SearchX : CircleAlert}
        title={missing ? "Service not found" : "Service couldn’t be loaded"}
        description={missing ? "It may have been deleted, or the link is out of date." : "The console couldn’t read this service. Try again, or go back to the service list."}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {!missing && <Button variant="outline" onClick={() => void svc.refetch()}><RefreshCw />Retry</Button>}
          <Button variant="outline" asChild><Link to="/ns/$ns/services" params={{ ns }}>Back to services</Link></Button>
        </div>
      </EmptyPanel>
    </div>;
  }
  if (!svc.data) return <div className="p-6"><Skeleton className="h-40" /></div>;
  const s = svc.data;
  const monitoringUrl = info.data?.monitoring_url;
  const latest = deployments.data?.items[0];
  const placed = findTier(models.data, s.tier);
  const tier = placed?.tier;
  const health = serviceHealth(s, cells.data ?? [], latest, availableCredits(namespace.data) < 0 && (tier?.credits_per_hour ?? 0) > 0);
  const repo = parseRepo(s.repo_url);
  const runtime = allRuntimes(models.data).find((r) => r.id === s.runtime);
  const network = networks.data?.find((n) => n.id === s.network);
  const allowed = new Set<string>(["overview", "deployments", "environment", "settings"]);
  if (s.type === "web") { allowed.add("domains"); allowed.add("traffic"); }
  if (monitoringUrl) allowed.add("monitoring");
  if (runtime?.shell) allowed.add("shell");
  if (runtime?.rpc || requested === "actions") allowed.add("actions");
  const tab = info.isFetched && models.isFetched && !allowed.has(requested) ? "overview" : requested;

  return (
    <ServicePostInstall key={s.id} service={s}><div className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
      <Tabs value={tab} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 shrink-0 flex-col gap-6 px-4 pt-4 pb-4 sm:px-6 sm:pt-6">
      <Button variant="ghost" size="sm" className="w-fit -ml-2" asChild><Link to="/ns/$ns/services" params={{ ns }}><ArrowLeft />Services</Link></Button>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <ServiceIcon service={s} variant="brand" className="size-12" />
          <div className="min-w-0">
            <h1 className="text-2xl font-medium tracking-tight">{s.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <StatusLabel health={health} />
              {s.repo_url ? (
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                  <GitBranch className="size-4" />
                  <span className="truncate font-mono">{repo?.path ?? s.repo_url}</span>
                </span>
              ) : s.source_filename ? (
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                  <FileCode2 className="size-4" />
                  <span className="truncate font-mono">{s.source_filename}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <RuntimeIcon runtime={runtime} className="size-4" />
                  {runtime?.name ?? "Application"}
                </span>
              )}
              <BranchOf ns={ns} service={s} />
              <MissingRefNotice service={s} />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {host && (
            <Button variant="outline" size="lg" asChild>
              <a href={`https://${host}`} target="_blank" rel="noreferrer">
                Visit <ExternalLink />
              </a>
            </Button>
          )}
          <DeployButton service={s} canPickRef={!!s.repo_url} />
        </div>
      </div>

          <div className="min-w-0 w-full overflow-x-auto border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsList variant="line" aria-label="Service navigation" className="w-max min-w-full justify-start gap-1 p-0 group-data-horizontal/tabs:h-12">
              {serviceTabs.filter((id) => allowed.has(id)).map((id) => {
                const Icon = tabIcon[id];
                return (
                <TabsTrigger key={id} value={id} className="h-12 flex-none gap-2 px-4 focus-visible:border-transparent focus-visible:bg-muted/60 focus-visible:ring-0 focus-visible:outline-none data-active:text-primary after:bottom-0 after:bg-primary" asChild>
                  <Link
                    to={id === "overview" ? "/ns/$ns/services/$service" : "/ns/$ns/services/$service/$tab"}
                    params={id === "overview" ? { ns, service: name } : { ns, service: name, tab: id }}
                    activeOptions={{ exact: true }}
                  >
                    <Icon className="size-4" />{tabLabel[id]}
                  </Link>
                </TabsTrigger>
              ); })}
            </TabsList>
          </div>
        </div>

        <TabsContent value="overview" className="flex min-w-0 flex-col gap-6 px-4 pb-4 sm:px-6 sm:pb-6">
          <div className="grid items-stretch gap-4 xl:grid-cols-3">
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Globe className="size-4 text-primary" />Connectivity</CardTitle><CardDescription>{host ? "Your service’s public addresses" : "How other services reach this application"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {host ? <div className="border bg-muted/20 p-3"><HostLine host={host} href={`https://${host}`} label="public address" /></div> : <p className="border bg-muted/20 p-3 text-sm text-muted-foreground">{s.type === "private" ? network ? "Available inside its private network" : "Join a private network to connect to this service" : s.type === "web" ? "Public address is not available yet" : "This service runs without a public address"}</p>}
                {s.type === "web" && <CustomDomainLinks owner={{ kind: "service", id: s.id }} />}
                {network && <Field label="Private hostname"><HostLine host={`${privateName(s.name, network.name)}${s.type === "private" ? `:${s.port}` : ""}`} label="private hostname" /></Field>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"><span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">{region ? <span className="inline-flex items-center gap-1.5" title={region.name}><CountryFlag country={region.country} className="h-3 w-auto" />{region.display_name || region.name}</span> : s.region_name && <span className="font-mono">{s.region_name}</span>}{(region || s.region_name) && <span aria-hidden>·</span>}<span className="capitalize">{s.type} service</span></span><Link to="/ns/$ns/services/$service/$tab" params={{ ns, service: s.name, tab: s.type === "web" ? "domains" : "settings" }} className="font-medium hover:underline">{s.type === "web" ? "Manage domains" : "Connection settings"} →</Link></div>
              </CardContent>
            </Card>
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2">{s.repo_url ? <GitBranch className="size-4 text-primary" /> : <FileCode2 className="size-4 text-primary" />}{s.repo_url ? "Repository" : s.source_filename ? "Editor source" : "Application"}</CardTitle><CardDescription>{s.repo_url ? "Code deployed from your Git repository" : s.source_filename ? "A single source file, edited here" : "Runtime and release information"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {repo ? <a href={`https://${repo.host}/${repo.path}`} target="_blank" rel="noreferrer" className="flex items-start gap-2 font-mono text-sm hover:underline"><span className="min-w-0 flex-1 break-all">{repo.host}/{repo.path}</span><ExternalLink className="mt-1 size-3 shrink-0 text-muted-foreground" /></a> : <p className="break-all font-mono text-sm">{s.source_filename || runtime?.name || "Managed application"}</p>}
                <div className="grid min-w-0 grid-cols-2 gap-4">
                  <Field label="Runtime"><ServiceRuntime service={s} models={models.data} /></Field>
                  <Field label={s.repo_url ? "Branch or tag" : "Current release"}><span className="break-all font-mono text-xs">{s.repo_url ? s.ref || "Default branch" : s.expand?.release ? `v${s.expand.release.version} · ${shortSha(s.expand.release.commit_sha)}` : "Not deployed"}</span>{s.repo_url && <MissingRefNotice service={s} className="mt-1 flex items-center gap-1.5 text-xs text-warning" />}</Field>
                </div>
                <div className="min-w-0 border-t pt-3"><p className="mb-1.5 text-xs text-muted-foreground">Start command</p><p className="break-all font-mono text-xs">{s.entrypoint || "Provided by runtime"}</p></div>
                {s.repo_url && <div className="min-w-0"><p className="mb-1.5 text-xs text-muted-foreground">Build command</p><p className="truncate font-mono text-xs" title={s.build_script}>{s.build_script || "No build step"}</p></div>}
                {s.compiled && <div className="min-w-0"><p className="mb-1.5 text-xs text-muted-foreground">Binary</p><p className="truncate font-mono text-xs" title={s.target_binary}>{s.target_binary}</p></div>}
                {s.repo_url && <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"><span className="font-mono text-muted-foreground">{s.expand?.release ? `v${s.expand.release.version} · ${shortSha(s.expand.release.commit_sha)}` : "Not deployed"}</span><Link to="/ns/$ns/services/$service/$tab" params={{ ns, service: s.name, tab: "settings" }} className="font-medium hover:underline">Build settings →</Link></div>}
              </CardContent>
            </Card>
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Box className="size-4 text-primary" />Compute</CardTitle><CardDescription>{placed ? `${placed.model.name} · ` : ""}{s.ondemand ? "On-demand" : `${s.cell_count} ${s.cell_count === 1 ? "cell" : "cells"}`} × {tier?.name ?? "—"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {tier ? <><div className="flex flex-wrap gap-6"><Metric label="Total CPU" value={formatCpu(tier.cpu * s.cell_count)} /><Metric label="Total memory" value={formatMemory(tier.memory_mb * s.cell_count)} /></div><div className="border-t pt-3"><p className="mb-2 text-xs text-muted-foreground">Per-cell throughput</p><TierLimits tier={tier} /></div></> : <p className="text-sm text-muted-foreground">Resource details are unavailable.</p>}
                <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs"><span className="text-muted-foreground">Allocated resources</span><Link to="/ns/$ns/services/$service/$tab" params={{ ns, service: s.name, tab: "settings" }} className="font-medium hover:underline">Adjust scale →</Link></div>
              </CardContent>
            </Card>
          </div>
          {s.source_filename && !s.repo_url && <EditorCard service={s} />}
          {s.repo_url && !s.parent && !runtime?.application && <BranchesCard ns={ns} service={s} />}
          {cells.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Cells couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void cells.refetch()}>Retry</Button></div> : cells.isLoading ? <Skeleton className="h-36" /> : <CellsCard service={s} cells={cells.data ?? []} />}
          <section className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-3"><h2 className="text-base font-medium">Latest activity</h2><Link to="/ns/$ns/services/$service/$tab" params={{ ns, service: s.name, tab: "deployments" }} className="text-xs font-medium hover:underline">All deployments →</Link></div>
            {deployments.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Deployment activity couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void deployments.refetch()}>Retry</Button></div> : deployments.isLoading ? <Skeleton className="h-24" /> : latest ? <DeploymentCard deployment={latest} serviceId={s.id} current /> : <p className="border p-5 text-sm text-muted-foreground">No deployments yet. Deploy this service to see activity here.</p>}
          </section>
        </TabsContent>

        {s.type === "web" && <TabsContent value="domains" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">{tab === "domains" && namespace.data && <ServiceDomains service={s} namespace={namespace.data} host={host} />}</TabsContent>}

        {monitoringUrl && <TabsContent value="monitoring" className="min-h-0 flex-1">{tab === "monitoring" && <ServiceMonitoring serviceId={s.id} />}</TabsContent>}

        <TabsContent value="deployments" className="flex min-w-0 flex-col gap-3 px-4 pb-4 sm:px-6 sm:pb-6">
          {deployments.data?.items.length ? (
            deployments.data.items.map((d, i) => <DeploymentCard key={d.id} deployment={d} serviceId={s.id} current={i === 0} compact={i > 0} />)
          ) : (
            <p className="text-muted-foreground">No deployments yet.</p>
          )}
        </TabsContent>

        <TabsContent value="environment" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">
          <EnvironmentCard service={s} />
        </TabsContent>

        <TabsContent value="actions" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">{tab === "actions" && <ServiceOperations key={s.id} service={s} />}</TabsContent>

        {runtime?.shell && <TabsContent value="shell" className="min-h-0 min-w-0 flex-1">{tab === "shell" && <ServiceShell serviceId={s.id} />}</TabsContent>}

        {s.type === "web" && <TabsContent value="traffic" className="flex min-w-0 flex-col gap-5 px-4 pb-4 sm:px-6 sm:pb-6">
          <PortsCard service={s} namespace={namespace.data} />
          <div className="grid items-stretch gap-5 xl:grid-cols-2 [&>*:only-child]:col-span-full">
            <RoutesCard service={s} namespace={namespace.data} host={host} />
            <HttpCard service={s} />
          </div>
        </TabsContent>}

        <TabsContent value="settings" className="flex min-w-0 flex-col gap-8 px-4 pb-4 sm:px-6 sm:pb-6">
          <div className={cn("grid items-stretch gap-5", !runtime?.application && "xl:grid-cols-2")}>
            {!runtime?.application && <BuildCard service={s} />}
            <ScaleCard service={s} />
          </div>
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Rocket className="size-4 text-primary" />Automatic deploys</CardTitle>
              <CardDescription>Choose when this service redeploys automatically.</CardDescription>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-3">
              {s.git_provider === "github" && <ProviderDeploysCard service={s} />}
              <StayCurrentSettings service={s} />
              {s.repo_url && !s.source_filename && !runtime?.application && <WebhookCard service={s} />}
            </CardContent>
          </Card>
          <section className="flex min-w-0 flex-col gap-4">
            <div><h2 className="text-base font-medium">Attached resources</h2><p className="mt-1 text-sm text-muted-foreground">Volumes and networks attached to this service.</p></div>
            <div className="grid items-stretch gap-5 xl:grid-cols-2">
              <VolumesCard ns={ns} service={s} />
              <NetworkCard ns={ns} service={s} />
            </div>
          </section>
          <DangerZone ns={ns} service={s} />
        </TabsContent>
      </Tabs>
    </div></ServicePostInstall>
  );
}

function StayCurrentSettings({ service }: { service: Service }) {
  const qc = useQueryClient();
  const info = usePlatformInfo();
  const forced = !!info.data?.stay_current_required;
  const save = useMutation({
    mutationFn: (stay_current: boolean) => pb.collection("services").update<Service>(service.id, { stay_current }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["service"] });
      toast.success("Stay Current updated");
    },
    onError: (e: any) => {
      qc.invalidateQueries({ queryKey: ["info"] });
      toast.error(e?.response?.data?.stay_current?.message ?? e.message);
    },
  });
  return (
      <div className="flex min-w-0 items-center justify-between gap-3 border p-4">
        <div className="min-w-0">
          <CardTitle id="stay-current-title" className="flex items-center gap-2"><RefreshCw className="size-4 text-primary" />Stay Current</CardTitle>
          <CardDescription id="stay-current-description" className="mt-1.5">Redeploy when runtime update is available.</CardDescription>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0" tabIndex={forced ? 0 : undefined}>
              <Switch id="stay-current" className={forced ? "pointer-events-none" : undefined} aria-labelledby="stay-current-title" aria-describedby="stay-current-description" checked={forced || (save.isPending ? save.variables : service.stay_current)} disabled={info.isPending || forced || save.isPending} onCheckedChange={(checked) => save.mutate(checked)} />
            </span>
          </TooltipTrigger>
          {forced && <TooltipContent>Required during testing phase.</TooltipContent>}
        </Tooltip>
      </div>
  );
}

function EditorCard({ service }: { service: Service }) {
  const qc = useQueryClient();
  const draftKey = `angelcloud:source-draft:${service.id}`;
  const [filename, setFilename] = useState(service.source_filename);
  const [code, setCode] = useState(service.source_code);
  const draftTimer = useRef<number | undefined>(undefined);
  const [diffOpen, setDiffOpen] = useState(false);
  const [draft, setDraft] = useState<SourceDraft | null>(() => readSourceDraft(draftKey));
  useEffect(() => {
    setFilename(service.source_filename);
    setCode(service.source_code);
  }, [service.source_filename, service.source_code]);
  useEffect(() => {
    if (draft && draft.filename === service.source_filename && draft.code === service.source_code) {
      removeSourceDraft(draftKey);
      setDraft(null);
    }
  }, [draft, draftKey, service.source_filename, service.source_code]);
  const next = { source_filename: filename.trim(), source_code: code };
  const dirty = next.source_filename !== service.source_filename || next.source_code !== service.source_code;
  const sourceBytes = new TextEncoder().encode(code).length;
  const valid = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(next.source_filename) && ![".", "..", ".git"].includes(next.source_filename) && !!code && sourceBytes <= 512000;
  useBlocker({
    shouldBlockFn: () => dirty && !window.confirm("Discard your unsaved source changes?"),
    enableBeforeUnload: dirty,
  });
  useEffect(() => {
    if (draft) return;
    if (!dirty) {
      removeSourceDraft(draftKey);
      return;
    }
    draftTimer.current = window.setTimeout(() => writeSourceDraft(draftKey, { filename, code, savedAt: new Date().toISOString() }), 250);
    return () => window.clearTimeout(draftTimer.current);
  }, [draft, draftKey, dirty, filename, code]);
  const deployed = useQuery({
    queryKey: ["deployed-source", service.id, service.release],
    enabled: !!service.release,
    queryFn: () => pb.send<{ release: string; version: number; source_filename: string; source_code: string }>(`/api/services/${service.id}/deployed-source`, {}),
  });
  const save = useMutation({
    mutationFn: async (deploy: boolean) => {
      if (dirty) await pb.collection("services").update(service.id, next);
      if (deploy) await pb.send(`/api/services/${service.id}/deploy`, { method: "POST", body: {} });
      return deploy;
    },
    onSuccess: (deployed) => {
      window.clearTimeout(draftTimer.current);
      removeSourceDraft(draftKey);
      setDraft(null);
      toast.success(deployed ? `Deploying ${next.source_filename}` : "Code saved. The next deploy uses it.");
      qc.invalidateQueries({ queryKey: ["service"] });
      if (deployed) qc.invalidateQueries({ queryKey: ["deployments"] });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      const field = Object.keys(data)[0];
      toast.error(field ? data[field].message : (e?.response?.message ?? e.message));
    },
  });
  return (
    <>
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="flex items-center gap-2"><FileCode2 className="size-4 text-primary" />Source editor</CardTitle><span className={cn("text-xs", dirty ? "text-warning" : "text-muted-foreground")} role="status">{dirty ? "Unsaved changes" : "All changes saved"}</span></div>
        <CardDescription>Edit, save, and deploy your source file. Your running release changes only when you deploy.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {draft && (draft.filename !== service.source_filename || draft.code !== service.source_code) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <span>A local draft from {new Date(draft.savedAt).toLocaleString()} is available.</span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => { removeSourceDraft(draftKey); setDraft(null); }}>Discard</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => { setFilename(draft.filename); setCode(draft.code); setDraft(null); }}>Restore draft</Button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="editor-filename">Filename</Label>
          <Input id="editor-filename" className="w-full font-mono sm:w-72" value={filename} onChange={(e) => setFilename(e.target.value)} spellCheck={false} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="editor-code" className="sr-only">Code</Label>
          <LazyCodeEditor
            id="editor-code"
            label="Code"
            filename={filename}
            value={code}
            onChange={setCode}
            height="36rem"
            dirty={dirty}
            valid={valid}
            saving={save.isPending}
            onSave={() => save.mutate(false)}
            onDeploy={() => save.mutate(true)}
            onDiff={() => setDiffOpen(true)}
            diffDisabled={!service.release || deployed.isLoading || deployed.isError}
          />
        </div>
      </CardContent>
      <CardFooter className="flex-wrap justify-end gap-2 border-t">
        <span className="mr-auto text-xs text-muted-foreground">Saving updates the source. Deploying creates a release.</span>
        <Button variant="outline" disabled={!dirty || !valid || save.isPending} onClick={() => save.mutate(false)}>Save</Button>
        <Button disabled={!valid || save.isPending} onClick={() => save.mutate(true)}>
          {save.isPending ? <Loader2 className="animate-spin" /> : <Rocket />} Save & deploy
        </Button>
      </CardFooter>
    </Card>
    <Dialog open={diffOpen} onOpenChange={setDiffOpen}>
      <DialogContent className="h-[90vh] sm:max-w-[min(96vw,90rem)]">
        <DialogHeader>
          <DialogTitle>Changes to {filename}</DialogTitle>
          <DialogDescription>
            Comparing the editor with {deployed.data?.version ? `deployed release v${deployed.data.version}` : "the deployed release"}. Removed content is red; added content is green.
          </DialogDescription>
        </DialogHeader>
        {deployed.data && <LazyCodeDiff filename={filename} original={deployed.data.source_code} value={code} />}
      </DialogContent>
    </Dialog>
    </>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "sm:col-span-2")}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function DeployButton({ service, canPickRef }: { service: Service; canPickRef: boolean }) {
  const qc = useQueryClient();
  const [ref, setRef] = useState("");
  const [open, setOpen] = useState(false);
  const deploy = useMutation({
    mutationFn: (r: string) => pb.send(`/api/services/${service.id}/deploy`, { method: "POST", body: { ref: r } }),
    onSuccess: () => {
      toast.success("Deploying");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["deployments"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  return (
    <div className="pixel-join flex">
      <Button size="lg" onClick={() => deploy.mutate("")} disabled={deploy.isPending}>
        {deploy.isPending ? <Loader2 className="animate-spin" /> : <Rocket />} Deploy
      </Button>
      {canPickRef && (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="lg" className="border-l border-primary-foreground/20 px-2" aria-label="Deploy another ref">
            <ChevronDown />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              deploy.mutate(ref);
            }}
          >
            <Label htmlFor="deploy-ref">Deploy a branch, tag or commit</Label>
            <Input id="deploy-ref" className="font-mono" placeholder={service.ref} value={ref} onChange={(e) => setRef(e.target.value)} autoFocus />
            <Button type="submit" disabled={deploy.isPending}>
              Deploy {ref || service.ref}
            </Button>
          </form>
        </PopoverContent>
      </Popover>
      )}
    </div>
  );
}

function CellsCard({ service, cells }: { service: Service; cells: Cell[] }) {
  const hasNotes = cells.some((cell) => cell.last_exit_reason);
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="border-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="flex items-center gap-2"><Box className="size-4 text-primary" />Cells</CardTitle><span className="text-xs text-muted-foreground">{cells.filter((c) => c.actual_state === "running" && c.desired_state === "running").length} running · {service.ondemand ? "On-demand" : `${service.cell_count} configured`}</span></div>
        <CardDescription>Live instances of your service, with their release and current state.</CardDescription>
      </CardHeader>
      {cells.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Slot</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Release</TableHead>
              <TableHead>Started</TableHead>
              {hasNotes && <TableHead className="pr-6">Note</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody className="font-mono text-sm">
            {cells.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="pl-6 tabular-nums">{c.slot}</TableCell>
                <TableCell className="font-sans">
                  <CellState cell={c} />
                </TableCell>
                <TableCell>
                  v{c.expand?.release?.version} <span className="text-muted-foreground">{shortSha(c.expand?.release?.commit_sha)}</span>
                </TableCell>
                <TableCell className="text-muted-foreground">{timeAgo(c.ready_at || c.created)}</TableCell>
                {hasNotes && <TableCell className="max-w-64 truncate pr-6 text-muted-foreground" title={c.last_exit_reason}>{c.last_exit_reason}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <CardContent className="py-6 text-sm text-muted-foreground">{service.ondemand && service.release ? "The service has no allocated cells." : `No cells yet. Deploy to start ${service.cell_count === 1 ? "one" : service.cell_count}.`}</CardContent>
      )}
    </Card>
  );
}

function DeploymentCard({ deployment: d, serviceId, current, compact }: { deployment: Deployment; serviceId: string; current?: boolean; compact?: boolean }) {
  const rel = d.expand?.release;
  const built = d.events?.some((e) => e.message.includes("building"));
  return (
    <Card className="gap-3 py-4">
      <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4">
        <div className="w-28">
          <DeploymentState deployment={d} />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <GitCommitHorizontal className="size-4 shrink-0 text-muted-foreground" />
          <span className="font-mono text-sm">{shortSha(rel?.commit_sha) || "…"}</span>
          <span className="truncate text-sm text-muted-foreground">{d.kind === "env_change" ? "Environment variables changed" : rel?.ref ? `Deploy of ${rel.ref}` : "Deploy"}</span>
          {current && <span className="border px-1.5 text-xs">latest</span>}
        </div>
        <span className="font-mono text-xs text-muted-foreground">v{rel?.version}</span>
        <span className="text-xs text-muted-foreground">{timeAgo(d.created)}</span>
      </CardContent>
      {!compact && (d.events?.length ?? 0) > 0 && (
        <CardFooter className="block border-t px-4 pt-3">
          <ol className="flex flex-col gap-1 font-mono text-xs text-muted-foreground">
            {d.events!.map((e, i) => (
              <li key={i} className="flex gap-3">
                <span className="tabular-nums">{e.at.slice(11, 19)}</span>
                <span className="text-foreground">{e.message}</span>
              </li>
            ))}
          </ol>
          {built && rel && <BuildLog serviceId={serviceId} releaseId={rel.id} live={d.status === "checking_out" || d.status === "building"} failed={d.status === "failed"} />}
        </CardFooter>
      )}
    </Card>
  );
}

function BuildLog({ serviceId, releaseId, live, failed }: { serviceId: string; releaseId: string; live: boolean; failed: boolean }) {
  const log = useQuery({
    queryKey: ["build-log", serviceId, releaseId],
    refetchInterval: live ? 2000 : false,
    queryFn: () => pb.send<{ log: string }>(`/api/services/${serviceId}/releases/${releaseId}/build-log`, {}),
  });
  return (
    <details className="mt-3" open={failed || live}>
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Build log</summary>
      {log.isPending ? <p className="mt-2 text-xs text-muted-foreground">Loading build log…</p>
        : log.isError ? <p className="mt-2 text-xs text-muted-foreground">Couldn't read the build log.</p>
        : <pre className="mt-2 max-h-80 overflow-auto border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap">{log.data?.log || "No build output."}</pre>}
    </details>
  );
}

function EnvironmentCard({ service }: { service: Service }) {
  const qc = useQueryClient();
  const models = useModels();
  const required = allRuntimes(models.data).find((r) => r.id === service.runtime)?.required_envs;
  const vars = useQuery({
    queryKey: ["env", service.id, service.env_version],
    queryFn: () => pb.send<{ vars: EnvVar[] }>(`/api/services/${service.id}/env`, {}).then((r) => r.vars),
  });
  const [rows, setRows] = useState<EnvRow[]>([]);
  const [original, setOriginal] = useState<EnvRow[]>([]);
  useEffect(() => {
    if (vars.data) {
      const next = applyRequired(vars.data.filter((v) => v.stage !== "build").map((v) => ({ key: v.key, value: v.secret ? "" : v.value, secret: v.secret, stored: v.secret, immutable: v.immutable || !!required?.[v.key]?.immutable, locked: !!(v.immutable || required?.[v.key]?.immutable) })), required);
      setRows(next);
      setOriginal(next);
    }
  }, [vars.data, required]);
  const dirty = envDirty(rows, original);
  const save = useMutation({
    mutationFn: () => pb.send<{ changed: boolean }>(`/api/services/${service.id}/env`, { method: "PUT", body: envPayloadKeeping(rows, (vars.data ?? []).filter((v) => v.stage === "build")) }),
    onSuccess: (r) => {
      toast.success(r.changed ? "Saved. Rolling the cells onto the new variables." : "Nothing changed");
      qc.invalidateQueries({ queryKey: ["env", service.id] });
      qc.invalidateQueries({ queryKey: ["service"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const platform: [string, string][] = [
    ...(service.port ? ([["PORT", String(service.port)]] as [string, string][]) : []),
    ...(service.additional_ports ?? []).map((p): [string, string] => [`ADDITIONAL_PORT_${p.slot}`, String(p.port)]),
    ["ANGEL_SERVICE_ID", "the service's ID"],
    ["ANGEL_SERVICE_NAME", service.name],
    ["ANGEL_RELEASE_VERSION", "the release's version"],
    ["ANGEL_GIT_COMMIT", "the release's commit"],
    ["ANGEL_CELL_ID", "the cell's ID"],
    ["ANGEL_CELL_SLOT", "the cell's slot"],
  ];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">Environment variables</CardTitle>
          <CardDescription>
            {rows.some((r) => r.required)
              ? "This runtime requires some variables, listed first. Saving makes a new release of the running code and rolls the cells onto it."
              : "Saving makes a new release of the running code and rolls the cells onto it, without downtime."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <EnvReference href={allRuntimes(models.data).find((r) => r.id === service.runtime)?.env_reference} />
          <EnvEditor rows={rows} onChange={setRows} namespace={service.namespace} network={service.network} serviceId={service.id} />
        </CardContent>
        <CardFooter className="justify-end border-t">
          <ActionHint hint={!dirty && !save.isPending ? "No changes to save" : undefined}>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !dirty}>
              {save.isPending && <Loader2 className="animate-spin" />} Save and roll
            </Button>
          </ActionHint>
        </CardFooter>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Set by the platform</CardTitle>
          <CardDescription>Always present, can't be overridden.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-2 text-xs">
            {platform.map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono font-semibold">{k}</dt>
                <dd className="text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function ScaleCard({ service }: { service: Service }) {
  const volumes = useVolumes(service.namespace);
  const hasVolumes = (volumes.data ?? []).some((v) => v.service === service.id && v.desired_state === "present");
  const qc = useQueryClient();
  const models = useModels();
  const runtime = allRuntimes(models.data).find((r) => r.id === service.runtime);
  const [tier, setTier] = useState(service.tier);
  const regions = useRegions();
  const configured = service.ondemand ? "ondemand" : service.cell_count;
  const [scale, setScale] = useState<CellCount>(configured);
  const cells = scale === "ondemand" ? 1 : scale;
  useEffect(() => {
    setTier(service.tier);
    setScale(configured);
  }, [service.tier, configured]);
  const dirty = tier !== service.tier || scale !== configured;
  const save = useMutation({
    mutationFn: () => pb.collection("services").update(service.id, { tier, cell_count: cells, ondemand: scale === "ondemand" }),
    onSuccess: () => {
      toast.success("Scaling");
      qc.invalidateQueries({ queryKey: ["service"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.ondemand?.message ?? e?.response?.data?.cell_count?.message ?? e?.response?.data?.tier?.message ?? e.message),
  });
  // A service can move between tier groups on the runner pool it runs on (its volumes and
  // checkout are there), as long as the group offers its runtime.
  const current = findTier(models.data, service.tier)?.model;
  const ondemandAvailable = !!regions.data?.find((r) => r.id === current?.region?.id || (!current && r.name === service.region_name))?.ondemand_available;
  const groups = (models.data ?? []).filter((m) => current && m.pool === current.pool && m.runtimes.some((r) => r.id === service.runtime));
  const [groupId, setGroupId] = useState("");
  const model = groups.find((m) => m.id === groupId) ?? current;
  const selected = model?.tiers.find((t) => t.id === tier);
  const pickGroup = (id: string) => {
    setGroupId(id);
    const next = groups.find((m) => m.id === id);
    if (next && !next.tiers.some((t) => t.id === tier)) setTier(next.tiers.find((t) => tierFits(t, runtime))?.id ?? "");
  };
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Box className="size-4 text-primary" />Compute & scale<DocsLink path="services/scaling/" topic="Compute & scale" /></CardTitle>
        <CardDescription>Choose the resources for each cell, then how many copies to run.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex items-center justify-between border-b pb-3 text-xs text-muted-foreground"><span>Resource allocation</span><span className="border px-2 py-1">Applies immediately</span></div>
        {groups.length > 1 ? (
          <ModelPicker models={groups} value={model?.id ?? ""} onChange={pickGroup} />
        ) : (
          model && (
            <div className="flex items-baseline justify-between gap-4 border bg-muted/40 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Model</span>
              <span className="font-mono font-semibold">{model.name}</span>
            </div>
          )
        )}
        {model ? (
          <TierSlider tiers={model.tiers} value={tier} onChange={setTier} minCpu={runtime?.min_cpu} minMemoryMB={runtime?.min_memory_mb} />
        ) : (
          <p className="text-sm text-muted-foreground">This service's tier is no longer offered. Contact your administrator to change it.</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 border bg-muted/30 p-4">
          <div>
            <div className="text-sm font-medium">Running cells</div>
            {selected && (
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {formatCpu(selected.cpu * cells)} · {formatMemory(selected.memory_mb * cells)} in total
              </div>
            )}
          </div>
          <CellStepper value={scale} onChange={setScale} allowOndemand={service.type === "web" && (!!service.ondemand || !!(runtime?.ondemand && ondemandAvailable))} max={hasVolumes ? 1 : 20} plusHint={hasVolumes ? "A volume limits this service to one running cell." : undefined} />
        </div>
      </CardContent>
      {(dirty || save.isPending) && <CardFooter className="mt-auto flex-wrap justify-end gap-2 border-t">
        <span className="mr-auto text-xs text-muted-foreground">Unsaved resource changes</span>
        <Button
          variant="outline"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setGroupId("");
            setTier(service.tier);
            setScale(configured);
          }}
        >
          Reset
        </Button>
        <Button disabled={!dirty || !selected || save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="animate-spin" />} Apply scaling
        </Button>
      </CardFooter>}
    </Card>
  );
}

function checkedMessage(checked: boolean | undefined) {
  return checked ? "Automatic deploys enabled." : "Automatic deploys disabled.";
}

/** Push auto-deploys belong to the connected provider, not the build-settings card. */
function ProviderDeploysCard({ service }: { service: Service }) {
  const qc = useQueryClient();
  const autoDeploy = useMutation({
    mutationFn: (checked: boolean) => pb.collection("services").update(service.id, { auto_deploy: checked }),
    onSuccess: () => {
      toast.success(checkedMessage(autoDeploy.variables));
      void qc.invalidateQueries({ queryKey: ["service"] });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  if (service.git_provider !== "github") return null;
  return <div className="flex min-w-0 items-center justify-between gap-3 border p-4">
    <div className="min-w-0">
      <CardTitle id="auto-deploy-title" className="flex items-center gap-2"><GitHubMark className="size-4 text-primary" />GitHub</CardTitle>
      <CardDescription id="auto-deploy-description" className="mt-1.5">Deploy every push to {service.ref || service.git_default_branch || "the default branch"}.</CardDescription>
    </div>
    <Switch id="auto-deploy" aria-labelledby="auto-deploy-title" aria-describedby="auto-deploy-description" checked={!!service.auto_deploy} disabled={autoDeploy.isPending} onCheckedChange={(checked) => autoDeploy.mutate(checked)} />
  </div>;
}

/**
 * What each deploy checks out, builds and starts. Saving changes nothing that's running: the
 * next deploy copies these into its release. Applications bring their own command and have
 * no repository, so they don't get this card.
 */
function BuildCard({ service }: { service: Service }) {
  const qc = useQueryClient();
  const models = useModels();
  const runtime = allRuntimes(models.data).find((r) => r.id === service.runtime);
  const { ns } = useParams({ strict: false }) as { ns: string };
  const serviceProvider = service.git_provider === "github" ? "github" : "git";
  const [provider, setProvider] = useState<"github" | "git">(serviceProvider);
  const [githubSelection, setGithubSelection] = useState<GitHubSelection | null>(() => serviceProvider === "github" ? {
    installation: service.git_installation ?? "",
    repoId: service.git_repo_id ?? "",
    fullName: service.git_repo ?? "",
    defaultBranch: service.git_default_branch ?? "",
  } : null);
  const [ref, setRef] = useState(service.ref);
  const [repoUrl, setRepoUrl] = useState(service.repo_url);
  const [gitSecret, setGitSecret] = useState(service.git_secret ?? "");
  const [rootDir, setRootDir] = useState(service.root_dir ?? "");
  const [buildScript, setBuildScript] = useState(service.build_script ?? "");
  const [compiled, setCompiled] = useState(!!service.compiled);
  const [targetBinary, setTargetBinary] = useState(service.target_binary ?? "");
  const [entrypoint, setEntrypoint] = useState(service.entrypoint);
  const branches = useBranches(service);
  const githubConnections = useGitHubConnections(service.namespace);
  const githubReady = !!githubConnections.data?.items.some((connection) => connection.live);
  const vars = useQuery({
    queryKey: ["env", service.id, service.env_version],
    queryFn: () => pb.send<{ vars: EnvVar[] }>(`/api/services/${service.id}/env`, {}).then((r) => r.vars),
  });
  const storedBuildRows = (): EnvRow[] => (vars.data ?? []).filter((v) => v.stage === "build").map((v) => ({ key: v.key, value: v.secret ? "" : v.value, secret: v.secret, stored: v.secret, stage: "build" }));
  const [buildVars, setBuildVars] = useState<EnvRow[]>([]);
  const [ask, setAsk] = useState<null | "cache" | "repo">(null);
  const [changeOpen, setChangeOpen] = useState(false);
  const storeRecord = useQuery({
    queryKey: ["service", "store", service.parent],
    enabled: !!service.parent,
    refetchInterval: slowPoll,
    queryFn: () => pb.collection("services").getOne<Service>(service.parent!),
  });
  const resetError = service.parent ? (storeRecord.data?.git_reset_error ?? "") : (service.git_reset_error ?? "");
  const reset = () => {
    setProvider(serviceProvider);
    setGithubSelection(serviceProvider === "github" ? {
      installation: service.git_installation ?? "",
      repoId: service.git_repo_id ?? "",
      fullName: service.git_repo ?? "",
      defaultBranch: service.git_default_branch ?? "",
    } : null);
    setRef(service.ref);
    setRepoUrl(service.repo_url);
    setGitSecret(service.git_secret ?? "");
    setRootDir(service.root_dir ?? "");
    setBuildScript(service.build_script ?? "");
    setCompiled(!!service.compiled);
    setTargetBinary(service.target_binary ?? "");
    setEntrypoint(service.entrypoint);
    setBuildVars(storedBuildRows());
  };
  useEffect(reset, [serviceProvider, service.git_installation, service.git_repo_id, service.git_repo, service.git_default_branch, service.ref, service.repo_url, service.git_secret, service.root_dir, service.build_script, service.compiled, service.target_binary, service.entrypoint, vars.data]);
  // A branch builds from its parent's repository with its parent's credentials. A parent with
  // branches keeps its repository, though its credentials can change.
  const isBranch = !!service.parent;
  const sourceEditable = !isBranch && !(branches.data?.length);
  // A Git parent with branches keeps its URL but can still change the credentials its
  // branches share. A branch always uses its parent's.
  const credentialsEditable = !isBranch && serviceProvider === "git" && !!service.repo_url;
  function switchProvider(next: "github" | "git") {
    if (next === provider) return;
    setProvider(next);
    // GitHub ref semantics ("" follows the default branch) differ from Git's; always
    // reset toward GitHub so a round-trip can't keep a stale "master".
    if (next === "github") setRef("");
    if (next === "git" && !ref.trim()) setRef("master");
  }
  const usage = useNamespaceUsage(service.namespace);
  const parent = useQuery({
    queryKey: ["service-by-id", service.parent],
    enabled: !!service.parent,
    queryFn: () => pb.collection("services").getOne<Service>(service.parent!),
  });
  const familyId = service.parent || service.id;
  const familyName = service.parent ? (parent.data?.name ?? service.name) : service.name;
  const cacheBytes = usage.data?.used.build_caches?.find((c) => c.service_id === familyId)?.bytes ?? 0;
  const sharedCache = isBranch || (branches.data?.length ?? 0) > 0;
  const clearCache = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/build-cache/clear`, { method: "POST" }),
    onSuccess: () => {
      setAsk(null);
      toast.success("Build cache cleared. The next build starts fresh.");
      void qc.invalidateQueries({ queryKey: ["usage", service.namespace] });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  const resetRepo = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/repo/reset`, { method: "POST" }),
    onSuccess: () => {
      setAsk(null);
      toast.success("Repository reset. The current branch is downloading again.");
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  const allowsCompiled = runtime ? !!runtime.compiled_default : true;
  const compiledOn = allowsCompiled && compiled;
  const next: Partial<Service> = {
    ...(service.repo_url ? { ref: ref.trim(), root_dir: rootDir.trim().replace(/^\/+/, "") } : {}),
    build_script: buildScript.trim(),
    compiled: compiledOn,
    target_binary: compiledOn ? targetBinary.trim() : "",
    entrypoint: entrypoint.trim(),
  };
  if (service.repo_url && sourceEditable) {
    next.git_provider = provider;
    if (provider === "github") {
      next.git_installation = githubSelection?.installation ?? "";
      next.git_repo_id = githubSelection?.repoId ?? "";
      if (serviceProvider !== "github") next.auto_deploy = true;
    } else {
      next.git_installation = "";
      next.git_repo_id = "";
      next.repo_url = repoUrl.trim();
      next.git_secret = gitSecret;
      next.auto_deploy = false;
    }
  }
  if (service.repo_url && credentialsEditable) next.git_secret = gitSecret;
  const varsDirty = JSON.stringify(buildVars.filter((r) => r.key.trim())) !== JSON.stringify(storedBuildRows());
  const sourceDirty = !service.repo_url ? false : sourceEditable
    ? provider !== serviceProvider ||
      (provider === "github"
        ? (githubSelection?.installation ?? "") !== (service.git_installation ?? "") ||
          (githubSelection?.repoId ?? "") !== (service.git_repo_id ?? "") ||
          ref.trim() !== service.ref
        : repoUrl.trim() !== service.repo_url || ref.trim() !== service.ref || gitSecret !== (service.git_secret ?? ""))
    : ref.trim() !== service.ref || (credentialsEditable && gitSecret !== (service.git_secret ?? ""));
  const rootDirty = !!service.repo_url && rootDir.trim().replace(/^\/+/, "") !== (service.root_dir ?? "");
  const workflowDirty = sourceDirty || rootDirty || next.build_script !== (service.build_script ?? "") || next.compiled !== !!service.compiled || next.target_binary !== (service.target_binary ?? "") || next.entrypoint !== service.entrypoint;
  const dirty = workflowDirty || varsDirty;
  const save = useMutation({
    mutationFn: async () => {
      if (workflowDirty) await pb.collection("services").update(service.id, next);
      if (varsDirty) await pb.send(`/api/services/${service.id}/env`, { method: "PUT", body: envPayloadKeeping(buildVars, (vars.data ?? []).filter((v) => v.stage !== "build")) });
    },
    onSuccess: () => {
      toast.success("Saved. The next deploy uses it.");
      qc.invalidateQueries({ queryKey: ["service"] });
      qc.invalidateQueries({ queryKey: ["env", service.id] });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      const field = Object.keys(data)[0];
      toast.error(field ? data[field].message : (e?.response?.message ?? e.message));
    },
  });
  const repo = parseRepo(repoUrl);
  const sourceReady = !service.repo_url || !sourceEditable || (provider === "github" ? !!githubSelection : !!repo && !repo.hasCredentials && (repo.transport !== "ssh" || !!gitSecret));
  const refReady = !service.repo_url || provider === "github" || !!ref.trim();
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Workflow className="size-4 text-primary" />Deployment workflow<DocsLink path="services/build-and-run/" topic="Deployment workflow" /></CardTitle>
        <CardDescription>From source code to a running service. Changes apply on your next deploy.</CardDescription>
        {runtime && <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label="Workflow actions"><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {service.repo_url && <DropdownMenuItem onSelect={() => setAsk("repo")}>Reset repository</DropdownMenuItem>}
              <DropdownMenuItem disabled={!!runtime.required_mount_path} onSelect={() => setChangeOpen(true)}>Change runtime…</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>}
      </CardHeader>
      <CardContent>
        {resetError && <p className="mb-4 flex items-start gap-2 text-sm text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{resetError}</p>}
        <div className="flex flex-col">
          <div className="relative border-l border-primary/25 pb-6 pl-6 ml-3">
            <span className="absolute -left-3 top-0 flex size-6 items-center justify-center border bg-card font-mono text-xs text-primary">1</span>
            <h3 className="mb-3 text-sm font-medium">Source</h3>
            {service.repo_url ? (
              <div className="flex min-w-0 flex-col gap-4">
                {sourceEditable ? (
                  <>
                    <SourceProviderCards
                      value={provider}
                      onChange={switchProvider}
                      githubDescription={githubConnections.isPending ? "Checking the GitHub connection…" : githubConnections.data && !githubConnections.data.available ? "Not available on this platform yet." : githubReady ? "Clone from GitHub repository." : "Connect it in Settings → Integrations."}
                    />
                    {provider === "github" ? (
                      <GitHubSource ns={ns} nsId={service.namespace} selection={githubSelection} onSelection={setGithubSelection} ref={ref} onRefChange={setRef} workDir={rootDir} onWorkDirChange={setRootDir} />
                    ) : (
                      <RepositorySource ns={ns} nsId={service.namespace} url={repoUrl} onUrlChange={setRepoUrl} secret={gitSecret} onSecretChange={setGitSecret} id="build-repo" />
                    )}
                  </>
                ) : serviceProvider === "git" && !isBranch ? (
                  <RepositorySource ns={ns} nsId={service.namespace} url={repoUrl} onUrlChange={setRepoUrl} secret={gitSecret} onSecretChange={setGitSecret} id="build-repo" urlLocked="This service has branches, so its repository stays the same. Its credentials can still change, and its branches use them too." />
                ) : (
                  <div className="grid gap-1.5">
                    <Label>Repository</Label>
                    <div className="flex min-w-0 items-center gap-2 border bg-muted/20 px-3 py-2">
                      <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-mono text-sm">{serviceProvider === "github" ? service.git_repo : repo ? `${repo.host}/${repo.path}` : service.repo_url}</span>
                      {serviceProvider === "github" && <a href={`https://github.com/${service.git_repo}`} target="_blank" rel="noreferrer" className="ml-auto shrink-0 text-muted-foreground hover:text-foreground" aria-label="Open on GitHub"><ExternalLink className="size-3" /></a>}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">{isBranch ? "A branch builds from its parent’s repository, with its parent’s credentials." : "This service has branches, so its repository stays the same. Delete them to switch sources."}</p>
                  </div>
                )}
                {(!sourceEditable || provider === "git") && <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="build-ref">Branch or tag</Label>
                    <Input id="build-ref" className="font-mono" value={ref} onChange={(e) => setRef(e.target.value)} placeholder={provider === "github" ? `Default branch (${service.git_default_branch || "default"})` : "master"} spellCheck={false} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="build-workdir">Working directory</Label>
                    <Input id="build-workdir" className="font-mono" placeholder="/" value={rootDir} onChange={(e) => setRootDir(e.target.value)} spellCheck={false} />
                  </div>
                </div>}
              </div>
            ) : (
              <div className="min-w-0"><p className="text-xs text-muted-foreground">Source file</p><p className="mt-2 break-all font-mono text-xs">{service.source_filename}</p></div>
            )}
          </div>
          <div className="relative ml-3 border-l border-primary/25 pb-6 pl-6">
            <span className="absolute -left-3 top-0 flex size-6 items-center justify-center border bg-card font-mono text-xs text-primary">2</span>
            <div className="mb-3 flex items-baseline gap-2"><Label htmlFor="build-script">Build</Label><span className="text-xs text-muted-foreground">Optional</span></div>
            <Textarea id="build-script" className="min-h-28 bg-muted/20 font-mono text-sm" placeholder={runtime?.example_build_script} value={buildScript} onChange={(e) => setBuildScript(e.target.value)} spellCheck={false} />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Runs after checkout with your environment variables and the build variables below. $ANGEL_BUILD_CACHE is the build cache. A failing command stops the deploy.</p>
            {allowsCompiled && (
            <div className="mt-4 flex items-start gap-2.5">
              <Checkbox id="build-compiled" className="mt-0.5" checked={compiled} onCheckedChange={(checked) => setCompiled(checked === true)} />
              <div className="grid gap-1">
                <Label htmlFor="build-compiled">Compiled binary</Label>
                <p className="text-xs text-muted-foreground">Compile into a single binary. Can reduce startup time and slightly reduce storage cost.</p>
              </div>
            </div>
            )}
            {allowsCompiled && compiled && (
              <div className="mt-3 grid gap-1.5">
                <Label htmlFor="build-target-binary">Binary path</Label>
                <Input id="build-target-binary" className="font-mono" placeholder={service.repo_url ? runtime?.target_binary_example : runtime?.target_binary_example_editor} value={targetBinary} onChange={(e) => setTargetBinary(e.target.value)} spellCheck={false} />
                <p className="text-xs text-muted-foreground">The running service gets this file and not the rest of the source. The path is relative to the working directory.</p>
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border px-3 py-2">
              <div>
                <p className="text-sm">Build cache</p>
                <p className="text-xs text-muted-foreground">{cacheBytes > 0 ? formatRepoBytes(cacheBytes) : "Empty"}{sharedCache ? ". Shared by this service and its branches." : ""}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setAsk("cache")}>Clear</Button>
            </div>
            <div className="mt-4"><BuildVariables rows={buildVars} onChange={setBuildVars} /></div>
          </div>
          <div className="relative ml-3 pl-6">
            <span className="absolute -left-3 top-0 flex size-6 items-center justify-center border bg-card font-mono text-xs text-primary">3</span>
            <Label htmlFor="build-entrypoint" className="mb-3">Run</Label>
            <div className="relative"><Terminal className="absolute left-3 top-2 size-4 text-muted-foreground" /><Input id="build-entrypoint" className="pl-9 font-mono" placeholder={runtime?.example_entrypoint || "./start.sh"} value={entrypoint} onChange={(e) => setEntrypoint(e.target.value)} spellCheck={false} /></div>
            <p className="mt-2 text-xs text-muted-foreground">The command that starts your service, from its working directory.</p>
          </div>
        </div>
      </CardContent>
      <Dialog open={ask !== null} onOpenChange={(open) => !open && !clearCache.isPending && !resetRepo.isPending && setAsk(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ask === "repo" ? "Reset repository?" : "Clear build cache?"}</DialogTitle>
            <DialogDescription>
              {ask === "repo"
                ? (sharedCache
                  ? `This deletes the Git repository stored for ${familyName} and its branches, and downloads their current branches again. Running cells keep the files they are serving.`
                  : `This deletes the stored Git repository for ${familyName} and downloads the current branch again. Running cells keep the files they are serving.`)
                : (sharedCache
                  ? `This clears the build cache for ${familyName} and its branches. Their next builds download and compile everything again.`
                  : `This clears the build cache for ${familyName}. Its next build downloads and compiles everything again.`)}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={clearCache.isPending || resetRepo.isPending} onClick={() => setAsk(null)}>Cancel</Button>
            <Button disabled={clearCache.isPending || resetRepo.isPending} onClick={() => (ask === "repo" ? resetRepo : clearCache).mutate()}>
              {(clearCache.isPending || resetRepo.isPending) && <Loader2 className="animate-spin" />}
              {ask === "repo" ? "Reset repository" : "Clear cache"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ChangeRuntimeDialog ns={ns} service={service} open={changeOpen} onOpenChange={setChangeOpen} />
      {(dirty || save.isPending) && <CardFooter className="mt-auto flex-wrap justify-end gap-2 border-t">
        <span className="mr-auto text-xs text-muted-foreground">Saved changes apply on the next deploy</span>
        <Button variant="outline" disabled={save.isPending} onClick={reset}>Reset</Button>
        <Button disabled={!sourceReady || !refReady || !next.entrypoint || (compiledOn && !targetBinary.trim()) || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Loader2 className="animate-spin" />}Save workflow</Button>
      </CardFooter>}
    </Card>
  );
}

function HttpCard({ service }: { service: Service }) {
  const configs = useQuery({
    queryKey: ["traffic-configs", service.id],
    queryFn: () => pb.send<ServiceTrafficConfigs>(`/api/services/${service.id}/traffic-configs`, { method: "GET" }),
  });
  const [selected, setSelected] = useState<string[]>(service.edge_configs ?? []);
  useEffect(() => {
    setSelected(configs.data?.selected ?? service.edge_configs ?? []);
  }, [configs.data, service.edge_configs]);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: ({ next }: { id: string; next: string[] }) => pb.collection("services").update(service.id, { edge_configs: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["service"] });
      qc.invalidateQueries({ queryKey: ["traffic-configs", service.id] });
    },
    onError: (e: any) => {
      setSelected(configs.data?.selected ?? service.edge_configs ?? []);
      toast.error(e?.response?.data?.edge_configs?.message ?? e.message);
    },
  });
  const rows = (configs.data?.items ?? []).filter((c) => !c.hidden);
  if (configs.isPending) return <Card><CardContent className="flex items-center gap-2 p-6"><Loader2 className="size-4 animate-spin" />Loading public traffic configurations…</CardContent></Card>;
  if (configs.isError) return <Card><CardHeader><CardTitle>Public traffic</CardTitle><CardDescription>Could not load traffic configurations.</CardDescription></CardHeader><CardContent><Button variant="outline" onClick={() => configs.refetch()}>Retry</Button></CardContent></Card>;
  const on = new Set(selected);
  const toggle = (id: string, enabled: boolean) => {
    const chosen = rows.find((c) => c.id === id);
    const siblings = new Set((configs.data?.items ?? []).filter((c) => c.kind === chosen?.kind).map((c) => c.id));
    const next = enabled ? [...selected.filter((x) => !siblings.has(x)), id] : selected.filter((x) => x !== id);
    setSelected(next);
    save.mutate({ id, next });
  };
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="flex items-center gap-2"><Globe className="size-4 text-primary" />Public traffic<DocsLink path="services/public-traffic/" topic="Public traffic" /></CardTitle></div>
        <CardDescription>Control how HTTP requests are handled before they reach your service.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No public traffic configurations are available.</p>}
        {rows.map((c) => {
          const enabled = on.has(c.id);
          const pending = save.isPending && save.variables?.id === c.id;
          return (
            <div key={c.id} className={cn("flex items-center gap-3 border p-4", enabled && c.available && "border-primary bg-primary/5")}>
              {pending ? <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" /> : iconNames.includes(c.icon as IconName) ? <DynamicIcon name={c.icon as IconName} className={cn("size-4 shrink-0", enabled && c.available ? "text-primary" : "text-muted-foreground")} /> : <Globe className="size-4 shrink-0 text-muted-foreground" />}
              <div className="min-w-0 flex-1"><p id={`edge-${c.id}-name`} className="text-sm font-medium">{c.name}</p>{c.description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{c.description}</p>}{!c.available && <p className="mt-1 text-xs text-muted-foreground"><span className="font-medium">Unavailable.</span> {c.reason}{enabled && " Remove this selection to turn it off."}</p>}</div>
              <Switch id={`edge-${c.id}`} aria-labelledby={`edge-${c.id}-name`} checked={enabled} disabled={!configs.data?.can_write || save.isPending || (!c.available && !enabled)} onCheckedChange={(v) => toggle(c.id, v)} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function NetworkCard({ ns, service }: { ns: string; service: Service }) {
  const qc = useQueryClient();
  const networks = useNetworks(service.namespace);
  // Only networks in the service's region can be joined.
  const region = useServiceRegion(service);
  const joinable = (networks.data ?? []).filter((n) => networkInRegion(n, region?.id) || n.id === service.network);
  const [network, setNetwork] = useState(service.network);
  useEffect(() => setNetwork(service.network), [service.network]);
  const save = useMutation({
    mutationFn: () => pb.collection("services").update(service.id, { network }),
    onSuccess: () => {
      toast.success(network ? "Joining the network" : "Leaving the network");
      qc.invalidateQueries({ queryKey: ["service"] });
      qc.invalidateQueries({ queryKey: ["services"] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.network?.message ?? e.message),
  });
  const selected = networks.data?.find((n) => n.id === network);
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><NetworkIcon className="size-4 text-primary" />Private network<DocsLink path="domains-and-networks/#connect-services-privately" topic="Private network" /></CardTitle>
        <CardDescription>Connect to other services using a private hostname. Network changes replace cells one at a time.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {joinable.length ? (
          <>
            <NetworkSelect networks={joinable} region={region?.id} value={network} onChange={setNetwork} />
            {selected && (
              <p className="mt-2 border bg-muted/30 p-3 text-xs text-muted-foreground">
                {network === service.network ? "Private hostname" : "Hostname after applying"}<HostLine className="mt-1 text-foreground" host={privateName(service.name, selected.name)} label="private hostname" />
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {networks.data?.length && region ? `This namespace has no networks in ${region.display_name}.` : "This namespace has no networks."}{" "}
            <Link to="/ns/$ns/networks" params={{ ns }} className="text-foreground underline underline-offset-4">
              Create one
            </Link>{" "}
            to connect services privately.
          </p>
        )}
      </CardContent>
      {(network !== service.network || save.isPending) && <CardFooter className="mt-auto justify-end gap-2 border-t">
        <Button variant="outline" disabled={network === service.network || save.isPending} onClick={() => setNetwork(service.network)}>
          Reset
        </Button>
        <Button disabled={network === service.network || save.isPending} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="animate-spin" />} Apply network
        </Button>
      </CardFooter>}
    </Card>
  );
}

function VolumesCard({ ns, service }: { ns: string; service: Service }) {
  const volumes = useVolumes(service.namespace);
  const models = useModels();
  const members = useQuery({
    queryKey: ["members", service.namespace],
    queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${service.namespace}/members`, {}),
  });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  const canBrowse = !!role && role !== "viewer";
  const [attaching, setAttaching] = useState(false);
  const [detaching, setDetaching] = useState<Volume | null>(null);
  const attached = (volumes.data ?? []).filter((v) => v.service === service.id);
  const pool = findTier(models.data, service.tier)?.model.pool;
  const free = (volumes.data ?? []).filter((v) => !v.service && v.desired_state === "present" && v.pool === pool);
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-primary" />Persistent storage</CardTitle>
        <CardDescription>
          Data that survives deploys. Attached volumes limit the service to one cell.{" "}
          <Link to="/ns/$ns/storage" params={{ ns }} className="text-foreground underline underline-offset-4">
            Manage volumes
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {attached.length ? (
          attached.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 border bg-muted/20 p-3 text-sm">
              <div className="flex min-w-0 flex-col gap-1">
                <span>
                  <span className="break-all font-mono">/srv/{v.mount_path}</span>
                  <span className="text-muted-foreground"> · {v.name}</span>
                </span>
                <span className="text-xs text-muted-foreground">{volumeUsage(v)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <VolumeState volume={v} />
                {canBrowse && (v.status === "ready" && v.desired_state !== "deleted" ? (
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: v.name }} search={{ path: "" }}>Browse files</Link>
                  </Button>
                ) : <Button variant="outline" size="sm" disabled title="Volume must be ready to browse files">Browse files</Button>)}
                <Button variant="ghost" size="sm" onClick={() => setDetaching(v)}>
                  Detach
                </Button>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">No volumes attached.</p>
        )}
      </CardContent>
      <CardFooter className="mt-auto flex-wrap justify-end gap-3 border-t">
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button variant="outline" disabled={!free.length || service.cell_count > 1} onClick={() => setAttaching(true)}>
                Attach a volume
              </Button>
            </span>
          </TooltipTrigger>
          {(!free.length || service.cell_count > 1) && (
            <TooltipContent>{service.cell_count > 1 ? "Scale to one cell first." : "No unattached volume on this service's model."}</TooltipContent>
          )}
        </Tooltip>
      </CardFooter>
      <AttachVolume service={service} volumes={free} models={models.data ?? []} open={attaching} onOpenChange={setAttaching} />
      {detaching && <DetachVolume volume={detaching} serviceName={service.name} open onOpenChange={(o) => !o && setDetaching(null)} />}
    </Card>
  );
}

function DangerZone({ ns, service }: { ns: string; service: Service }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const branches = useBranches(service);
  const hasBranches = !!branches.data?.length;
  const remove = useMutation({
    mutationFn: () => pb.collection("services").delete(service.id),
    onSuccess: () => {
      toast.success(`Deleted ${service.name}`);
      qc.invalidateQueries({ queryKey: ["services"] });
      navigate({ to: "/ns/$ns/services", params: { ns } });
    },
    onError: (e: any) => toast.error(e.message),
  });
  return (
    <Card className="min-w-0 gap-4 border-destructive/30 bg-destructive/3 ring-destructive/20 sm:flex-row sm:items-center sm:justify-between">
      <CardHeader className="min-w-0 flex-1">
        <CardTitle className="text-sm">Danger zone</CardTitle>
        <CardDescription>{hasBranches ? "Delete this service’s branches first. A service can’t be deleted while it has branches." : "Stops every cell and removes the service, its releases, deployments and environment variables. This can't be undone."}</CardDescription>
      </CardHeader>
      <div className="shrink-0 px-4">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="destructive" disabled={hasBranches}>
              <Trash2 /> Delete service
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete {service.name}?</DialogTitle>
              <DialogDescription>
                Type <span className="font-mono text-foreground">{service.name}</span> to confirm.
              </DialogDescription>
            </DialogHeader>
            <Input className="font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
            <DialogFooter>
              <Button variant="destructive" disabled={confirm !== service.name || remove.isPending} onClick={() => remove.mutate()}>
                Delete service
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Card>
  );
}
