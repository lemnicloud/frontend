import { useNamespace } from "@/pages/Overview";
import { CopyButton } from "@/pages/Secrets";
import { eligibleVolumes, PageState, pageStatus, usePages, usePagesRealtime, usePagesWriter } from "@/pages/Pages";
import { useVolumes } from "@/pages/Volumes";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, AppWindow, ArrowLeft, Cloud, ExternalLink, FileText, Globe, HardDrive, LayoutDashboard, Link2, Loader2, Power, PowerOff, Route, Settings2, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { pb, type Page, type PageStatus, type Volume } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { HostLine } from "@/components/console";
import { CustomDomainLinks, DomainsPanel } from "@/components/service-domains";
import { CountryFlag, Metric, useRegions } from "@/components/service-controls";
import { formatStored } from "@/components/volume-meter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IconTile } from "@/components/icon-tile";

const pageTabs = ["overview", "domains", "settings"] as const;
type PageTab = (typeof pageTabs)[number];
const tabLabel: Record<PageTab, string> = { overview: "Overview", domains: "Domains", settings: "Settings" };
const tabIcon = { overview: LayoutDashboard, domains: Link2, settings: Settings2 };

/** One page: an overview of what it serves and how to publish, and its settings. */
export function PagePage() {
  const { ns, page: name, tab: tabParam } = useParams({ strict: false }) as { ns: string; page: string; tab?: string };
  const tab: PageTab = pageTabs.includes(tabParam as PageTab) ? (tabParam as PageTab) : "overview";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const pages = usePages(nsId);
  usePagesRealtime(nsId);
  const writer = usePagesWriter(nsId);
  const volumes = useVolumes(nsId);
  const regions = useRegions();
  const [deleting, setDeleting] = useState(false);
  const [connecting, setConnecting] = useState<Volume | null>(null);
  const page = pages.data?.find((p) => p.name === name);
  const update = useMutation({
    mutationFn: (body: Partial<Pick<Page, "volume" | "spa" | "enabled">>) => pb.collection("pages").update<Page>(page!.id, body),
    // Wait for the refetch so switches don't flip back to the stale value in between.
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ["pages"] }),
      qc.invalidateQueries({ queryKey: ["page-for-volume"] }),
      qc.invalidateQueries({ queryKey: ["usage"] }),
    ]),
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      toast.error(data.volume?.message ?? data.spa?.message ?? data.enabled?.message ?? e.message);
    },
  });
  const remove = useMutation({
    mutationFn: () => pb.collection("pages").delete(page!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pages"] });
      qc.invalidateQueries({ queryKey: ["page-for-volume"] });
      qc.invalidateQueries({ queryKey: ["usage"] });
      toast.success(`Deleted ${name}`);
      void navigate({ to: "/ns/$ns/pages", params: { ns } });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });

  const back = <Button variant="ghost" size="sm" className="w-fit -ml-2" asChild><Link to="/ns/$ns/pages" params={{ ns }}><ArrowLeft />Pages</Link></Button>;
  if (namespace.isError || pages.isError) {
    return (
      <div className="flex flex-col gap-6 p-4 sm:p-6">
        {back}
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          This page couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void pages.refetch(); }}>Retry</Button>
        </div>
      </div>
    );
  }
  if (!pages.isFetched) return <div className="grid gap-6 p-4 sm:p-6"><Skeleton className="h-20" /><Skeleton className="h-64" /></div>;
  if (!page) {
    return (
      <div className="flex flex-col items-start gap-6 p-4 sm:p-6">
        {back}
        <p role="alert">Page not found.</p>
      </div>
    );
  }
  const volume = volumes.data?.find((v) => v.id === page.volume);
  const region = regions.data?.find((r) => r.id === page.region);
  const domain = volume?.s3_domain ?? "";
  const endpoint = namespace.data && domain ? `https://${namespace.data.slug}.${domain}` : "";
  const ready = page.status === "ready";
  const settingsLink = (label: string) => <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">{label} →</Link>;

  return (
    <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
      <Tabs value={tab} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 shrink-0 flex-col gap-6 px-4 pt-4 pb-4 sm:px-6 sm:pt-6">
          {back}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3 sm:gap-4">
              <IconTile icon={Globe} className="size-12 [&_svg]:size-5" />
              <div className="min-w-0">
                <h1 className="break-all text-2xl font-medium tracking-tight">{page.name}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <PageState page={page} />
                  {region ? <span className="inline-flex items-center gap-1.5 text-xs" title={region.name}><CountryFlag country={region.country} className="h-3 w-auto" />{region.display_name || region.name}</span> : <span className="font-mono text-xs">{page.region_name}</span>}
                  <span className="inline-flex items-center gap-1.5 text-xs">{page.spa ? <AppWindow className="size-3.5" /> : <FileText className="size-3.5" />}{page.spa ? "Single-page app" : "Static site"}</span>
                </div>
                {!writer && <p className="mt-2 text-xs text-muted-foreground">Only owners, admins, and developers can change this page.</p>}
              </div>
            </div>
            {ready && page.url && (
              <Button variant="outline" size="lg" asChild>
                <a href={page.url} target="_blank" rel="noreferrer">Visit <ExternalLink /></a>
              </Button>
            )}
          </div>

          <div className="min-w-0 w-full overflow-x-auto border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsList variant="line" aria-label="Page navigation" className="w-max min-w-full justify-start gap-1 p-0 group-data-horizontal/tabs:h-12">
              {pageTabs.map((id) => {
                const Icon = tabIcon[id];
                return (
                  <TabsTrigger key={id} value={id} className="h-12 flex-none gap-2 px-4 focus-visible:border-transparent focus-visible:bg-muted/60 focus-visible:ring-0 focus-visible:outline-none data-active:text-primary after:bottom-0 after:bg-primary" asChild>
                    <Link
                      to={id === "overview" ? "/ns/$ns/pages/$page" : "/ns/$ns/pages/$page/$tab"}
                      params={id === "overview" ? { ns, page: page.name } : { ns, page: page.name, tab: id }}
                      activeOptions={{ exact: true }}
                    >
                      <Icon className="size-4" />{tabLabel[id]}
                    </Link>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
        </div>

        <TabsContent value="overview" className="flex min-w-0 flex-col gap-6 px-4 pb-4 sm:px-6 sm:pb-6">
          {!ready && <StatusNotice ns={ns} page={page} volume={volume} />}
          <div className="grid items-stretch gap-4 xl:grid-cols-2">
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Globe className="size-4 text-primary" />Address</CardTitle><CardDescription>Where visitors reach this site</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {page.host ? <div className="border bg-muted/20 p-3"><HostLine host={page.host} href={ready ? page.url : undefined} label="page address" /></div> : <p className="border bg-muted/20 p-3 text-sm text-muted-foreground">This region no longer offers an address for pages.</p>}
                <CustomDomainLinks owner={{ kind: "page", id: page.id }} />
                <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-3 text-xs">
                  {settingsLink("Page settings")}
                </div>
              </CardContent>
            </Card>

            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-primary" />Files</CardTitle><CardDescription>{volume ? "The public volume this page serves" : "No volume connected"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {volume ? (
                  <>
                    <div className="flex flex-wrap gap-6">
                      <Metric label="Stored" value={formatStored(volume.live_used_bytes ?? volume.used_bytes ?? 0)} />
                      <Metric label="Capacity" value={formatStored(volume.size_mb * 1024 * 1024)} />
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Connect a public volume in this region to publish the site.</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  {volume ? <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: volume.name }} search={{ path: "" }} className="ml-auto font-medium hover:underline">Volume →</Link> : <><span className="text-muted-foreground">Nothing to serve yet</span>{settingsLink("Connect a volume")}</>}
                </div>
              </CardContent>
            </Card>

          </div>

          <Card className="min-w-0">
            <CardHeader><CardTitle className="flex items-center gap-2"><UploadCloud className="size-4 text-primary" />Publish an update</CardTitle><CardDescription>Sync a build directory into the volume.</CardDescription></CardHeader>
            <CardContent>
              {volume && endpoint ? (
                <div className="grid gap-4">
                  <div className="min-w-0">
                    <p className="mb-1.5 text-xs text-muted-foreground">S3 endpoint</p>
                    <Command value={endpoint} />
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1.5 text-xs text-muted-foreground">Upload a build</p>
                    <Command value={`aws s3 sync ./dist s3://${volume.name}${rootFolder(page.root) ? `/${rootFolder(page.root)}` : ""} --endpoint-url ${endpoint}`} />
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1.5 text-xs text-muted-foreground">Upload and remove files that are no longer in the build</p>
                    <Command value={`aws s3 sync ./dist s3://${volume.name}${rootFolder(page.root) ? `/${rootFolder(page.root)}` : ""} --delete --endpoint-url ${endpoint}`} />
                  </div>
                  <div className="flex justify-end border-t pt-3">
                    <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind: "s3" }} className="shrink-0 text-xs font-medium hover:underline">S3 keys →</Link>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{volume ? "S3 isn’t available in this volume’s region." : "Connect a volume to get the upload command."}</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="domains" className="flex min-w-0 flex-col gap-6 px-4 pb-4 sm:px-6 sm:pb-6">
          {tab === "domains" && namespace.data && <DomainsPanel owner={{ kind: "page", id: page.id }} namespace={namespace.data} host={page.host} />}
        </TabsContent>

        <TabsContent value="settings" className="flex min-w-0 flex-col gap-8 px-4 pb-4 sm:px-6 sm:pb-6">
          <div className="grid items-stretch gap-5 xl:grid-cols-2">
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Cloud className="size-4 text-primary" />Serving</CardTitle><CardDescription>The public volume whose files this page serves.</CardDescription></CardHeader>
              <CardContent>
                <VolumePicker
                  ns={ns}
                  page={page}
                  volumes={volumes.data ?? []}
                  pages={pages.data ?? []}
                  disabled={!writer || update.isPending}
                  onDisconnect={() => update.mutate({ volume: "" })}
                  onChoose={(id) => {
                    const chosen = volumes.data?.find((v) => v.id === id);
                    if (chosen && id !== page.volume) setConnecting(chosen);
                  }}
                />
              </CardContent>
            </Card>
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Options</CardTitle><CardDescription>Website settings.</CardDescription></CardHeader>
              <CardContent>
                <div className="flex flex-col divide-y">
                  <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div>
                      <Label htmlFor="page-spa" className="text-sm font-medium">Single-page app</Label>
                      <p className="mt-1 text-xs text-muted-foreground">Serve index.html for extensionless paths that match no file.</p>
                    </div>
                    <Switch id="page-spa" checked={page.spa} disabled={!writer || update.isPending} onCheckedChange={(spa) => update.mutate({ spa })} />
                  </div>
                  <RootFolder key={page.root} page={page} disabled={!writer} />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
          <Card className="min-w-0 gap-4 border-orange-500/30 bg-orange-500/3 ring-orange-500/20 sm:flex-row sm:items-center sm:justify-between">
            <CardHeader className="min-w-0 flex-1">
              <CardTitle className="text-sm">{page.enabled ? "Disable page" : "Page disabled"}</CardTitle>
              <CardDescription>{page.enabled ? "Visitors see an unavailable notice until the page is enabled again. The volume and its files stay." : "Visitors see an unavailable notice. Enable the page to serve its files again."}</CardDescription>
            </CardHeader>
            <div className="shrink-0 px-4">
              {page.enabled
                ? <Button variant="warning" disabled={!writer || update.isPending} onClick={() => update.mutate({ enabled: false })}>{update.isPending ? <Loader2 className="animate-spin" /> : <PowerOff />} Disable page</Button>
                : <Button variant="outline" disabled={!writer || update.isPending} onClick={() => update.mutate({ enabled: true })}>{update.isPending ? <Loader2 className="animate-spin" /> : <Power />} Enable page</Button>}
            </div>
          </Card>

          <Card className="min-w-0 gap-4 border-destructive/30 bg-destructive/3 ring-destructive/20 sm:flex-row sm:items-center sm:justify-between">
            <CardHeader className="min-w-0 flex-1">
              <CardTitle className="text-sm">Danger zone</CardTitle>
              <CardDescription>Deleting stops the site immediately. The volume and its public S3 access stay.</CardDescription>
            </CardHeader>
            <div className="shrink-0 px-4">
              <Button variant="destructive" disabled={!writer || remove.isPending} onClick={() => setDeleting(true)}><Trash2 /> Delete page</Button>
            </div>
          </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!connecting} onOpenChange={(open) => { if (!open) setConnecting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{page.volume ? "Replace the volume" : "Connect"} {connecting?.name}?</DialogTitle>
            <DialogDescription>
              Every file in <span className="font-mono">{connecting?.name}</span> becomes publicly readable at this page’s address. The volume’s S3 address is public too, and stays readable after the page is disconnected or deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConnecting(null)}>Cancel</Button>
            <Button
              disabled={update.isPending}
              onClick={() => { if (connecting) update.mutate({ volume: connecting.id }, { onSuccess: () => setConnecting(null) }); }}
            >
              {update.isPending && <Loader2 className="animate-spin" />} {page.volume ? "Replace" : "Connect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {page.name}?</DialogTitle>
            <DialogDescription>The site stops serving and the address stops working. The volume and its public S3 access stay.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(false)}>Cancel</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending && <Loader2 className="animate-spin" />} Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Why the page isn't serving, and the one place that fixes it. */
function StatusNotice({ ns, page, volume }: { ns: string; page: Page; volume?: Volume }) {
  const fixes: Partial<Record<PageStatus, ReactNode>> = {
    disabled: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Enable page →</Link>,
    unconfigured: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Connect a volume →</Link>,
    volume_unavailable: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Choose another volume →</Link>,
    volume_wrong_region: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Choose another volume →</Link>,
    needs_s3: volume && <Link to="/ns/$ns/storage/$volume/s3" params={{ ns, volume: volume.name }} className="font-medium hover:underline">Volume S3 settings →</Link>,
    needs_public: volume && <Link to="/ns/$ns/storage/$volume/s3" params={{ ns, volume: volume.name }} className="font-medium hover:underline">Volume S3 settings →</Link>,
    namespace_restricted: <Link to="/ns/$ns/settings" params={{ ns }} className="font-medium hover:underline">Billing →</Link>,
  };
  const serious = page.status === "namespace_restricted" || page.status === "needs_direct_s3" || page.status === "volume_wrong_region";
  return (
    <div role="status" className={cn("flex flex-wrap items-center justify-between gap-3 border p-4", serious ? "border-destructive/30 bg-destructive/3" : "border-warning/40 bg-warning/5")}>
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", serious ? "text-destructive" : "text-warning")} aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">{pageStatus[page.status].label}</p>
          {page.status_reason && <p className="mt-0.5 text-sm text-muted-foreground">{page.status_reason}</p>}
        </div>
      </div>
      {fixes[page.status] && <div className="shrink-0 text-xs">{fixes[page.status]}</div>}
    </div>
  );
}

/** A page's root folder without slashes, "" for the top level: the backend stores "/static" or "/". */
export function rootFolder(root?: string) {
  return (root ?? "").replace(/^\/+|\/+$/g, "");
}

/** A root folder as typed, always starting with "/" once anything is typed: "static" reads "/static". */
export function withLeadingSlash(value: string) {
  return value && !value.startsWith("/") ? `/${value}` : value;
}

/** The folder in the volume the page serves. Saved on its own, since a wrong folder empties the site. */
function RootFolder({ page, disabled }: { page: Page; disabled: boolean }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(rootFolder(page.root) ? `/${rootFolder(page.root)}` : "");
  const [error, setError] = useState("");
  const normalized = value.split("/").filter(Boolean).join("/");
  const save = useMutation({
    mutationFn: () => pb.collection("pages").update<Page>(page.id, { root: `/${normalized}` }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["pages"] });
      toast.success(normalized ? `Serving /${normalized}` : "Serving the volume’s top level");
    },
    onError: (e: any) => setError(e?.response?.data?.root?.message ?? e?.response?.message ?? e.message),
  });
  return (
    <form className="grid gap-2 py-3 first:pt-0 last:pb-0" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div>
        <Label htmlFor="page-root" className="text-sm font-medium">Root folder</Label>
        <p className="mt-1 text-xs text-muted-foreground">The folder in the volume to serve as the site, such as /static. Leave empty to serve the whole volume.</p>
      </div>
      <div className="flex gap-2">
        <Input id="page-root" className="font-mono" placeholder="/" value={value} disabled={disabled || save.isPending} aria-invalid={!!error} onChange={(e) => { setValue(withLeadingSlash(e.target.value)); setError(""); }} spellCheck={false} />
        <Button type="submit" variant="outline" disabled={disabled || save.isPending || normalized === rootFolder(page.root)}>{save.isPending && <Loader2 className="animate-spin" />}Save</Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </form>
  );
}

function Command({ value }: { value: string }) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <code className="min-w-0 flex-1 break-all border bg-muted/40 px-3 py-2 font-mono text-xs">{value}</code>
      <CopyButton value={value} label="Copy" />
    </div>
  );
}

function VolumePicker({ ns, page, volumes, pages, disabled, onChoose, onDisconnect }: {
  ns: string;
  page: Page;
  volumes: Volume[];
  pages: Page[];
  disabled: boolean;
  onChoose: (volume: string) => void;
  onDisconnect: () => void;
}) {
  const eligible = eligibleVolumes(volumes, page.region);
  const current = volumes.find((v) => v.id === page.volume);
  const options = current && !eligible.includes(current) ? [current, ...eligible] : eligible;
  return (
    <div className="grid gap-3">
      {page.volume ? (
        <div className="flex min-w-0 items-center justify-between gap-3 border bg-muted/20 p-3">
          <span className="flex min-w-0 items-center gap-2"><HardDrive className="size-4 shrink-0 text-muted-foreground" /><Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: current?.name ?? page.volume_name }} search={{ path: "" }} className="truncate font-mono text-sm hover:underline">{page.volume_name || page.volume}</Link></span>
          <Button variant="outline" size="sm" disabled={disabled} onClick={onDisconnect}>Disconnect</Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No volume connected. Choose a public volume in this region.</p>
      )}
      <div className="grid gap-1.5">
        <Label>{page.volume ? "Replace the volume" : "Connect a volume"}</Label>
        <Select value={page.volume || undefined} onValueChange={onChoose} disabled={disabled || options.length === 0}>
          <SelectTrigger className="w-full"><SelectValue placeholder={options.length ? "Choose a volume" : "No eligible volume"} /></SelectTrigger>
          <SelectContent>
            {options.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">Pick a public volume in this region. Pages can share a volume, each serving its own root folder. Make one public in <Link to="/ns/$ns/storage" params={{ ns }} className="text-foreground underline underline-offset-4">Storage</Link>.</p>
      </div>
    </div>
  );
}
