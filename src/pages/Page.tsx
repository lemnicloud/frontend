import { useNamespace } from "@/pages/Overview";
import { CopyButton } from "@/pages/Secrets";
import { eligibleVolumes, PageState, pageStatus, usePages, usePagesRealtime, usePagesWriter } from "@/pages/Pages";
import { useVolumes } from "@/pages/Volumes";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, AppWindow, ArrowLeft, Cloud, ExternalLink, FileText, Globe, HardDrive, LayoutDashboard, Loader2, Route, Settings2, ShieldAlert, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { pb, type Page, type PageStatus, type Volume } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { HostLine } from "@/components/console";
import { CountryFlag, Metric, useRegions } from "@/components/service-controls";
import { formatStored } from "@/components/volume-meter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyText } from "@/components/service-domains";
import { IconTile } from "@/components/icon-tile";

const pageTabs = ["overview", "settings"] as const;
type PageTab = (typeof pageTabs)[number];
const tabLabel: Record<PageTab, string> = { overview: "Overview", settings: "Settings" };
const tabIcon = { overview: LayoutDashboard, settings: Settings2 };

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
                <h1 className="break-all font-mono text-2xl font-medium tracking-tight">{page.name}</h1>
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
          <div className="grid items-stretch gap-4 xl:grid-cols-3">
            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Globe className="size-4 text-primary" />Address</CardTitle><CardDescription>Where visitors reach this site</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {page.host ? <div className="border bg-muted/20 p-3"><HostLine host={page.host} href={ready ? page.url : undefined} label="page address" /></div> : <p className="border bg-muted/20 p-3 text-sm text-muted-foreground">This region no longer offers an address for pages.</p>}
                <div className="grid min-w-0 grid-cols-2 gap-4">
                  <Field label="Status"><PageState page={page} /></Field>
                  <Field label="Serving">{page.enabled ? "On" : "Off"}</Field>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  <span className="text-muted-foreground">HTTPS only · HTTP redirects</span>
                  {settingsLink("Page settings")}
                </div>
              </CardContent>
            </Card>

            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-primary" />Files</CardTitle><CardDescription>{volume ? "The public volume this page serves" : "No volume connected"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {volume ? (
                  <>
                    <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: volume.name }} search={{ path: "" }} className="break-all font-mono text-sm hover:underline">{volume.name}</Link>
                    <div className="flex flex-wrap gap-6">
                      <Metric label="Stored" value={formatStored(volume.live_used_bytes ?? volume.used_bytes ?? 0)} />
                      <Metric label="Capacity" value={formatStored(volume.size_mb * 1024 * 1024)} />
                    </div>
                    <div className="border-t pt-3 text-xs">
                      <p className="mb-1.5 text-muted-foreground">S3 access</p>
                      <p className="inline-flex items-center gap-1.5">{volume.s3 && volume.public ? <><span className="size-2 bg-success" aria-hidden />Public</> : volume.s3 ? <><span className="size-2 bg-warning" aria-hidden />Private</> : <><span className="size-2 bg-warning" aria-hidden />Off</>}</p>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Connect a public volume in this region to publish the site.</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  {volume ? <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: volume.name }} search={{ path: "" }} className="font-medium hover:underline">Browse files →</Link> : <span className="text-muted-foreground">Nothing to serve yet</span>}
                  {settingsLink(volume ? "Change volume" : "Connect a volume")}
                </div>
              </CardContent>
            </Card>

            <Card className="h-full min-w-0">
              <CardHeader><CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Routing</CardTitle><CardDescription>{page.spa ? "Single-page app: unknown routes open index.html" : "Static site: each path is a file"}</CardDescription></CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <div>
                  <p className="mb-2 text-xs text-muted-foreground">A request for <span className="font-mono text-foreground">/about</span> tries</p>
                  <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-xs">
                    {["about", "about.html", "about/index.html", ...(page.spa ? ["index.html"] : []), "404.html"].map((file, index, all) => (
                      <li key={file} className="inline-flex items-center gap-1.5"><span className={cn("border px-1.5 py-0.5", page.spa && file === "index.html" && "border-primary/40 text-primary")}>{file}</span>{index < all.length - 1 && <span className="text-muted-foreground" aria-hidden>→</span>}</li>
                    ))}
                  </ol>
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-4 border-t pt-3">
                  <Field label="HTML"><span className="text-xs">Always revalidated</span></Field>
                  <Field label="Other files"><span className="text-xs">Cached 60 seconds</span></Field>
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  <span className="text-muted-foreground">Compressed when the browser accepts it</span>
                  {settingsLink("Change routing")}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0">
            <CardHeader><CardTitle className="flex items-center gap-2"><UploadCloud className="size-4 text-primary" />Publish an update</CardTitle><CardDescription>Sync a build directory into the volume. Files are live immediately; there are no versions.</CardDescription></CardHeader>
            <CardContent>
              {volume && endpoint ? (
                <div className="grid gap-4">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
                    <div className="min-w-0">
                      <p className="mb-1.5 text-xs text-muted-foreground">S3 endpoint</p>
                      <CopyText value={endpoint} label="S3 endpoint" />
                    </div>
                    <div className="min-w-0">
                      <p className="mb-1.5 text-xs text-muted-foreground">Upload a build</p>
                      <Command value={`aws s3 sync ./dist s3://${volume.name} --endpoint-url ${endpoint}`} />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1.5 text-xs text-muted-foreground">Upload and remove files that are no longer in the build</p>
                    <Command value={`aws s3 sync ./dist s3://${volume.name} --delete --endpoint-url ${endpoint}`} />
                  </div>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-t pt-3">
                    <p className="flex min-w-0 flex-1 basis-80 gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldAlert className="size-4 shrink-0 text-warning" aria-hidden />Everything in this volume is public to anyone with the address, including files synced by mistake such as .env or .git/. The volume’s S3 address stays readable after this page is deleted.</p>
                    <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind: "s3" }} className="shrink-0 text-xs font-medium hover:underline">S3 keys →</Link>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{volume ? "S3 isn’t available in this volume’s region." : "Connect a volume to get the upload command."}</p>
              )}
            </CardContent>
          </Card>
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
              <CardHeader><CardTitle className="flex items-center gap-2"><Route className="size-4 text-primary" />Options</CardTitle><CardDescription>How the site resolves paths and whether it is live.</CardDescription></CardHeader>
              <CardContent>
                <div className="flex flex-col divide-y">
                  <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div>
                      <Label htmlFor="page-spa" className="text-sm font-medium">Single-page app</Label>
                      <p className="mt-1 text-xs text-muted-foreground">Serve index.html for extensionless paths that match no file.</p>
                    </div>
                    <Switch id="page-spa" checked={page.spa} disabled={!writer || update.isPending} onCheckedChange={(spa) => update.mutate({ spa })} />
                  </div>
                  <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div>
                      <Label htmlFor="page-enabled" className="text-sm font-medium">Serve this page</Label>
                      <p className="mt-1 text-xs text-muted-foreground">While off, every request answers 503.</p>
                    </div>
                    <Switch id="page-enabled" checked={page.enabled} disabled={!writer || update.isPending} onCheckedChange={(enabled) => update.mutate({ enabled })} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0 gap-4 border-destructive/30 bg-destructive/3 ring-destructive/20 sm:flex-row sm:items-center sm:justify-between">
            <CardHeader className="min-w-0 flex-1">
              <CardTitle className="text-sm">Danger zone</CardTitle>
              <CardDescription>Deleting stops the site immediately. The volume and its public S3 access stay.</CardDescription>
            </CardHeader>
            <div className="shrink-0 px-4">
              <Button variant="destructive" disabled={!writer || remove.isPending} onClick={() => setDeleting(true)}><Trash2 /> Delete page</Button>
            </div>
          </Card>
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
    disabled: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Turn on serving →</Link>,
    unconfigured: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Connect a volume →</Link>,
    volume_unavailable: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Choose another volume →</Link>,
    volume_wrong_region: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Choose another volume →</Link>,
    volume_in_use: <Link to="/ns/$ns/pages/$page/$tab" params={{ ns, page: page.name, tab: "settings" }} className="font-medium hover:underline">Choose another volume →</Link>,
    needs_s3: volume && <Link to="/ns/$ns/storage/$volume/s3" params={{ ns, volume: volume.name }} className="font-medium hover:underline">Volume S3 settings →</Link>,
    needs_public: volume && <Link to="/ns/$ns/storage/$volume/s3" params={{ ns, volume: volume.name }} className="font-medium hover:underline">Volume S3 settings →</Link>,
    namespace_restricted: <Link to="/ns/$ns/settings" params={{ ns }} className="font-medium hover:underline">Billing →</Link>,
  };
  const serious = page.status === "namespace_restricted" || page.status === "needs_direct_s3" || page.status === "volume_in_use" || page.status === "volume_wrong_region";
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm">{children}</span>
    </div>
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
  const eligible = eligibleVolumes(volumes, pages, page.region, page.id);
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
        <p className="text-xs text-muted-foreground">Only public standalone volumes in {page.region_name} that no other page uses can be served. <Link to="/ns/$ns/storage" params={{ ns }} className="text-foreground underline underline-offset-4">Storage</Link></p>
      </div>
    </div>
  );
}
