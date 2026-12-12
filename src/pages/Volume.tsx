import { useNamespaceServices } from "@/hooks/use-namespace-services";
import { VolumeSnapshots } from "@/pages/VolumeSnapshots";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Cloud, Folder, Globe, HardDrive, History, KeyRound, Link2, Loader2, Settings, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { pb, currentUser, s3Endpoint, type MemberInfo, type Page, type Secret, type Service, type Volume } from "@/lib/pb";
import { formatStorage } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { AttachVolume, DeleteVolume, DetachVolume, errorMessage, ResizeVolume, useVolumes, useVolumesRealtime, VolumeState, volumeUsage } from "@/pages/Volumes";
import { rootFolder } from "@/pages/Page";
import { VolumeFiles } from "@/pages/VolumeFiles";
import { CopyButton } from "@/pages/Secrets";
import { RegionName, useModels } from "@/components/service-controls";
import { CopyText } from "@/components/service-domains";
import { dnsLabel, S3Badge, S3LevelPicker, s3SaveLabel, type S3Level } from "@/components/s3-access";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type VolumeTab = "files" | "snapshots" | "s3" | "settings";

const tabLabel: Record<VolumeTab, string> = { files: "Files", snapshots: "Snapshots", s3: "S3", settings: "Settings" };
const tabIcon: Record<VolumeTab, typeof Folder> = { files: Folder, snapshots: History, s3: Cloud, settings: Settings };

/** The pages that serve this volume, by name. Several may share one, each with its own root folder. */
function usePagesForVolume(volume?: Volume) {
  return useQuery({
    queryKey: ["page-for-volume", volume?.id],
    enabled: !!volume,
    queryFn: () => pb.collection("pages").getFullList<Page>({ filter: pb.filter("volume = {:v}", { v: volume!.id }), sort: "name" }),
  });
}

/** "page blog", "pages blog and docs", "pages blog, docs and shop". */
function pageNames(pages: Page[]) {
  const names = pages.map((p) => p.name);
  if (names.length === 1) return `page ${names[0]}`;
  return `pages ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function s3Level(v: Volume): S3Level {
  return !v.s3 ? "off" : v.public ? "public" : "private";
}

/** One volume: its files, S3 access, and settings, each a tab with its own address. */
export function VolumePage() {
  const { ns, volume: name } = useParams({ strict: false }) as { ns: string; volume: string };
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const requested: VolumeTab = pathname.endsWith("/snapshots") ? "snapshots" : pathname.endsWith("/s3") ? "s3" : pathname.endsWith("/settings") ? "settings" : "files";
  const navigate = useNavigate();
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const volumes = useVolumes(nsId);
  useVolumesRealtime(nsId);
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  const writer = !!role && role !== "viewer";
  const services = useNamespaceServices(nsId);
  const v = volumes.data?.find((x) => x.name === name);
  const pages = usePagesForVolume(v);
  // S3 is offered per region: the volume carries its region's S3 domain, empty without one.
  const domain = v?.s3_domain ?? "";
  const s3Offered = !!domain && !!namespace.data;
  // Without S3 in the volume's region there is no S3 tab to show.
  const tab: VolumeTab = requested === "s3" && !!v && !s3Offered ? "files" : requested;
  useEffect(() => {
    if (requested === "s3" && v && !domain) navigate({ to: "/ns/$ns/storage/$volume/files", params: { ns, volume: name }, search: { path: "" }, replace: true });
  }, [requested, v, domain, ns, name, navigate]);

  if (namespace.isError || volumes.isError) {
    return (
      <div className="p-4 sm:p-6">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          This volume couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void volumes.refetch(); }}>Retry</Button>
        </div>
      </div>
    );
  }
  if (!volumes.isFetched) return <div className="p-4 sm:p-6"><Skeleton className="h-40" /></div>;
  if (!v) {
    return (
      <div className="flex flex-col items-start gap-3 p-4 sm:p-6">
        <p role="alert">Volume not found.</p>
        <Button variant="outline" size="sm" asChild><Link to="/ns/$ns/storage" params={{ ns }}>Back to Storage</Link></Button>
      </div>
    );
  }
  const service = services.data?.find((s) => s.id === v.service);
  const tabs: VolumeTab[] = s3Offered ? ["files", "snapshots", "s3", "settings"] : ["files", "snapshots", "settings"];

  return (
    <div className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
      <Tabs value={tab} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 shrink-0 flex-col gap-6 px-4 pt-4 pb-4 sm:px-6 sm:pt-6">
          <Button variant="ghost" size="sm" className="w-fit -ml-2" asChild><Link to="/ns/$ns/storage" params={{ ns }}><ArrowLeft />Storage</Link></Button>
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <IconTile icon={HardDrive} className="size-12 [&_svg]:size-5" />
            <div className="min-w-0">
              <h1 className="truncate font-mono text-2xl font-medium tracking-tight" title={v.name}>{v.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <VolumeState volume={v} />
                <RegionName name={v.region_name} className="text-xs" />
                {service ? (
                  <Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="inline-flex min-w-0 items-center gap-1.5 text-xs hover:underline">
                    <Link2 className="size-3 shrink-0" /><span className="truncate font-mono">{service.name}</span>
                  </Link>
                ) : <span className="text-xs">{v.service ? "Attached" : "Not attached"}</span>}
                {s3Offered && <S3Badge level={s3Level(v)} />}
                {(pages.data ?? []).map((p) => (
                  <Link key={p.id} to="/ns/$ns/pages/$page" params={{ ns, page: p.name }} className="inline-flex min-w-0 items-center gap-1.5 text-xs hover:underline">
                    <Globe className="size-3 shrink-0" /><span className="truncate">Page {p.name}{rootFolder(p.root) ? ` · /${rootFolder(p.root)}` : ""}</span>
                  </Link>
                ))}
              </div>
              {v.last_error && <p role="alert" className="mt-2 text-xs text-destructive">{v.last_error}</p>}
            </div>
          </div>
          <div className="min-w-0 w-full overflow-x-auto border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsList variant="line" aria-label="Volume navigation" className="w-max min-w-full justify-start gap-1 p-0 group-data-horizontal/tabs:h-12">
              {tabs.map((id) => {
                const Icon = tabIcon[id];
                const className = "h-12 flex-none gap-2 px-4 focus-visible:border-transparent focus-visible:bg-muted/60 focus-visible:ring-0 focus-visible:outline-none data-active:text-primary after:bottom-0 after:bg-primary";
                return (
                  <TabsTrigger key={id} value={id} className={className} asChild>
                    {id === "files" ? (
                      <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: v.name }} search={{ path: "" }}><Icon className="size-4" />{tabLabel[id]}</Link>
                    ) : (
                      <Link to={id === "snapshots" ? "/ns/$ns/storage/$volume/snapshots" : id === "s3" ? "/ns/$ns/storage/$volume/s3" : "/ns/$ns/storage/$volume/settings"} params={{ ns, volume: v.name }}><Icon className="size-4" />{tabLabel[id]}</Link>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
        </div>

        <TabsContent value="files" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">{tab === "files" && <VolumeFiles />}</TabsContent>
        <TabsContent value="snapshots" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">{tab === "snapshots" && <VolumeSnapshots ns={ns} volume={v} writer={writer} />}</TabsContent>
        {s3Offered && (
          <TabsContent value="s3" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">
            {tab === "s3" && <VolumeS3 ns={ns} nsId={nsId!} slug={namespace.data!.slug} domain={domain} volume={v} writer={writer} />}
          </TabsContent>
        )}
        <TabsContent value="settings" className="min-w-0 px-4 pb-4 sm:px-6 sm:pb-6">
          {tab === "settings" && <VolumeSettings ns={ns} volume={v} service={service} services={services.data ?? []} servicesLoaded={services.isSuccess} pages={pages.data ?? []} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Who can reach the volume over S3, and everything needed to connect to it. */
function VolumeS3({ ns, nsId, slug, domain, volume: v, writer }: { ns: string; nsId: string; slug: string; domain: string; volume: Volume; writer: boolean }) {
  const qc = useQueryClient();
  const level = s3Level(v);
  const [choice, setChoice] = useState(level);
  useEffect(() => setChoice(level), [level]);
  const save = useMutation({
    mutationFn: (to: S3Level) => pb.collection("volumes").update(v.id, { s3: to !== "off", public: to === "public" }),
    // Stay pending until the volume is reloaded, so the choice doesn't snap back meanwhile.
    onSuccess: async (_, to) => {
      await qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(to === "off" ? `S3 access turned off for ${v.name}` : to === "public" ? `${v.name} is public` : `${v.name} is private`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const keys = useQuery({ queryKey: ["secrets", nsId], enabled: writer, queryFn: () => pb.send<Secret[]>(`/api/namespaces/${nsId}/secrets`, {}) });
  const keyCount = keys.data?.filter((k) => k.kind === "s3").length ?? 0;
  const ready = v.status === "ready" && v.desired_state !== "deleted";
  const endpoint = s3Endpoint(slug, domain);
  const virtual = dnsLabel.test(v.name);
  const objectBase = virtual ? `https://${v.name}.${slug}.${domain}` : `${endpoint}/${v.name}`;
  const env = `export AWS_ACCESS_KEY_ID=<access key id>\nexport AWS_SECRET_ACCESS_KEY=<secret>\nexport AWS_ENDPOINT_URL=${endpoint}\nexport AWS_REGION=auto`;
  const commands = `aws s3 ls s3://${v.name}/\naws s3 cp ./notes.txt s3://${v.name}/notes.txt\naws s3 sync ./backup s3://${v.name}/backup`;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Cloud className="size-4 text-primary" />Access</CardTitle>
          <CardDescription>Who can reach this volume with S3 tools such as the AWS CLI, rclone, or an SDK. The file browser also needs S3 on.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <S3LevelPicker name={v.name} value={choice} onChange={setChoice} disabled={!writer || !ready || save.isPending} />
          {choice === "public" && <p className="text-xs text-muted-foreground">Anyone with a file’s link can download it. Listing, uploading and deleting still need an access key.</p>}
          {!writer && <p className="text-xs text-muted-foreground">Only owners, admins, and developers can change access.</p>}
          {writer && !ready && <p className="text-xs text-muted-foreground">Access can be changed once the volume is ready.</p>}
        </CardContent>
        {writer && (
          <CardFooter className="justify-end gap-2 border-t">
            {choice !== level && <Button variant="outline" onClick={() => setChoice(level)} disabled={save.isPending}>Cancel</Button>}
            <Button disabled={choice === level || save.isPending || !ready} onClick={() => save.mutate(choice)}>
              {save.isPending && <Loader2 className="animate-spin" />}{s3SaveLabel(level, choice)}
            </Button>
          </CardFooter>
        )}
      </Card>

      {level === "off" ? (
        <div className="border border-dashed bg-card/50 p-6 text-center text-sm leading-relaxed text-muted-foreground">Turn on S3 access to get this volume’s address and connect tools such as the AWS CLI, rclone, or an SDK.</div>
      ) : (
        <div className="grid min-w-0 items-stretch gap-5 xl:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Connection</CardTitle>
              <CardDescription>Use these settings in any S3-compatible tool.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid min-w-0 gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="text-muted-foreground">Endpoint</dt>
                <dd className="min-w-0"><CopyText value={endpoint} label="S3 endpoint" /></dd>
                <dt className="text-muted-foreground">Bucket</dt>
                <dd className="min-w-0"><CopyText value={v.name} label="bucket name" /></dd>
                <dt className="text-muted-foreground">S3 region</dt>
                <dd className="min-w-0 font-mono">auto</dd>
                {!virtual && (
                  <>
                    <dt className="text-muted-foreground">Addressing</dt>
                    <dd className="min-w-0">Path-style. Turn on “force path style” if your tool has it.</dd>
                  </>
                )}
                {level === "public" && (
                  <>
                    <dt className="text-muted-foreground">Public links</dt>
                    <dd className="min-w-0 break-all font-mono text-xs leading-6">{objectBase}/<span className="text-muted-foreground">path/to/file</span></dd>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-primary" />Access keys</CardTitle>
              <CardDescription>Access keys are managed on the Secrets page. A key works for every volume with S3 on in this namespace.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              {!writer ? (
                <p className="text-muted-foreground">Ask an owner, admin, or developer for an access key.</p>
              ) : keys.isError ? (
                <p className="text-muted-foreground">Access keys couldn’t be loaded.</p>
              ) : !keys.data ? (
                <Skeleton className="h-5 w-40" />
              ) : (
                <p><span className="font-mono">{keyCount}</span> <span className="text-muted-foreground">{keyCount === 1 ? "access key" : "access keys"} in this namespace</span></p>
              )}
            </CardContent>
            {writer && (
              <CardFooter className="mt-auto justify-end border-t">
                <Button variant="outline" asChild>
                  <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind: "s3" }}>Go to Secrets</Link>
                </Button>
              </CardFooter>
            )}
          </Card>

          <Card className="min-w-0 xl:col-span-2">
            <CardHeader>
              <CardTitle>Connect with the AWS CLI</CardTitle>
              <CardDescription>Set your key in the shell, then run the commands. Apps take the same variables without <span className="font-mono">export</span>.</CardDescription>
            </CardHeader>
            <CardContent className="grid min-w-0 gap-3 2xl:grid-cols-2">
              <CodeBlock title="Shell" value={env} />
              <CodeBlock title="Commands" value={commands} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function CodeBlock({ title, value }: { title: string; value: string }) {
  return (
    <div className="min-w-0 border bg-muted/30">
      <div className="flex items-center justify-between border-b py-1 pr-1 pl-3 text-xs text-muted-foreground">{title}<CopyButton value={value} label="Copy" /></div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-6">{value}</pre>
    </div>
  );
}

/** Size, attachment, and deletion. */
function VolumeSettings({ ns, volume: v, service, services, servicesLoaded, pages }: { ns: string; volume: Volume; service?: Service; services: Service[]; servicesLoaded: boolean; pages: Page[] }) {
  const navigate = useNavigate();
  const models = useModels();
  const [resizing, setResizing] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [detaching, setDetaching] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const gone = v.desired_state === "deleted";
  const used = (v.used_bytes ?? 0) / 1048576;
  const share = Math.min(100, Math.max(0, (used / (v.size_mb || 1)) * 100));

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="grid min-w-0 items-stretch gap-5 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-primary" />Size</CardTitle>
            <CardDescription>Space is used as data is written, up to the size. Volumes can grow, never shrink.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span><span className="font-mono text-2xl tracking-tight">{formatStorage(Math.round(used))}</span><span className="ml-2 text-xs text-muted-foreground">of {formatStorage(v.size_mb)}</span></span>
              <span className="text-xs text-muted-foreground">{Math.round(share)}% used</span>
            </div>
            <div className="h-1 bg-muted" role="meter" aria-label={`${v.name} disk usage`} aria-valuemin={0} aria-valuemax={Math.max(1, v.size_mb)} aria-valuenow={Math.min(Math.max(1, v.size_mb), used)} aria-valuetext={volumeUsage(v)}>
              <div className={cn("h-full bg-primary", share >= 90 && "bg-warning")} style={{ width: `${share}%` }} />
            </div>
          </CardContent>
          <CardFooter className="mt-auto justify-end border-t">
            <Button variant="outline" disabled={gone} onClick={() => setResizing(true)}>Resize</Button>
          </CardFooter>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Link2 className="size-4 text-primary" />Attachment</CardTitle>
            <CardDescription>A volume attaches to one service, at a folder under /srv.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            {service ? (
              <div className="flex min-w-0 flex-col gap-1">
                <Link to="/ns/$ns/services/$service" params={{ ns, service: service.name }} className="truncate font-mono hover:underline">{service.name}</Link>
                <span className="break-all font-mono text-xs text-muted-foreground">/srv/{v.mount_path}</span>
              </div>
            ) : v.service ? (
              <p className="text-muted-foreground">{servicesLoaded ? "Attached to a service that’s unavailable." : "Loading attachment…"}</p>
            ) : (
              <p className="text-muted-foreground">Not attached. Attach it to a service to keep that service’s data across deploys.</p>
            )}
          </CardContent>
          <CardFooter className="mt-auto justify-end border-t">
            {v.service ? (
              <Button variant="outline" disabled={!service || gone} onClick={() => setDetaching(true)}><Unlink />Detach</Button>
            ) : (
              <Button variant="outline" disabled={!servicesLoaded || gone} onClick={() => setAttaching(true)}><Link2 />Attach to service</Button>
            )}
          </CardFooter>
        </Card>
      </div>

      <Card className="min-w-0 gap-4 border-destructive/30 bg-destructive/3 ring-destructive/20 sm:flex-row sm:items-center sm:justify-between">
        <CardHeader className="min-w-0 flex-1">
          <CardTitle className="text-sm">Danger zone</CardTitle>
          <CardDescription>{pages.length ? `This volume is served by ${pageNames(pages)}. Disconnect it before deleting the volume.` : v.service ? "Detach this volume before deleting it." : "Deleting destroys the volume’s data. This can’t be undone."}</CardDescription>
        </CardHeader>
        <div className="shrink-0 px-4">
          {pages.length ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}><Button variant="destructive" disabled><Trash2 /> Delete volume</Button></span>
              </TooltipTrigger>
              <TooltipContent>Disconnect this volume from {pageNames(pages)} first.</TooltipContent>
            </Tooltip>
          ) : (
            <Button variant="destructive" disabled={!!v.service || gone} onClick={() => setDeleting(true)}><Trash2 /> Delete volume</Button>
          )}
        </div>
      </Card>

      <ResizeVolume volume={v} open={resizing} onOpenChange={setResizing} />
      <AttachVolume volume={v} services={services} models={models.data ?? []} open={attaching} onOpenChange={setAttaching} />
      {service && <DetachVolume volume={v} serviceName={service.name} open={detaching} onOpenChange={setDetaching} />}
      <DeleteVolume volume={v} open={deleting} onOpenChange={setDeleting} onDeleted={() => navigate({ to: "/ns/$ns/storage", params: { ns } })} />
    </div>
  );
}
