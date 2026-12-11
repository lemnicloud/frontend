import { useNamespace } from "@/pages/Overview";
import { CopyButton } from "@/pages/Secrets";
import { PageState, usePages } from "@/pages/Pages";
import { useVolumes } from "@/pages/Volumes";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Cloud, Globe, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Page, type Volume } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CopyText } from "@/components/service-domains";
import { IconTile } from "@/components/icon-tile";

/** One page: what it serves, how it serves it, and how to upload files. */
export function PagePage() {
  const { ns, page: name } = useParams({ strict: false }) as { ns: string; page: string };
  const navigate = useNavigate();
  const qc = useQueryClient();
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const pages = usePages(nsId);
  const volumes = useVolumes(nsId);
  const [deleting, setDeleting] = useState(false);
  const page = pages.data?.find((p) => p.name === name);
  const update = useMutation({
    mutationFn: (body: Partial<Pick<Page, "volume" | "spa" | "enabled">>) => pb.collection("pages").update<Page>(page!.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pages"] });
      qc.invalidateQueries({ queryKey: ["usage"] });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      toast.error(data.volume?.message ?? data.spa?.message ?? data.enabled?.message ?? e.message);
    },
  });
  const remove = useMutation({
    mutationFn: () => pb.collection("pages").delete(page!.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pages"] });
      qc.invalidateQueries({ queryKey: ["usage"] });
      toast.success(`Deleted ${name}`);
      void navigate({ to: "/ns/$ns/pages", params: { ns } });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });

  if (namespace.isError || pages.isError) {
    return (
      <div className="p-4 sm:p-6">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          This page couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void pages.refetch(); }}>Retry</Button>
        </div>
      </div>
    );
  }
  if (!pages.isFetched) return <div className="p-4 sm:p-6"><Skeleton className="h-40" /></div>;
  if (!page) {
    return (
      <div className="flex flex-col items-start gap-3 p-4 sm:p-6">
        <p role="alert">Page not found.</p>
        <Button variant="outline" size="sm" asChild><Link to="/ns/$ns/pages" params={{ ns }}>Back to Pages</Link></Button>
      </div>
    );
  }
  const volume = volumes.data?.find((v) => v.id === page.volume);
  const domain = volume?.s3_domain ?? "";
  const endpoint = namespace.data && domain ? `https://${namespace.data.slug}.${domain}` : "";
  const sync = volume && endpoint ? `aws s3 sync ./dist s3://${volume.name} --endpoint-url ${endpoint}` : "";

  return (
    <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        <IconTile icon={Globe} className="size-12 [&_svg]:size-5" />
        <div className="min-w-0">
          <h1 className="break-all font-mono text-2xl font-medium tracking-tight">{page.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <PageState page={page} detail />
            <span className="text-xs text-muted-foreground">{page.region_name} · {page.host}</span>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Serving" icon={Cloud} description="The public volume whose files this page serves.">
          <VolumePicker ns={ns} page={page} volumes={volumes.data ?? []} pending={update.isPending} onChange={(volume) => update.mutate({ volume })} />
        </Card>
        <Card title="Options" icon={Globe} description="How the site resolves paths and whether it is live.">
          <div className="flex flex-col divide-y">
            <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <Label htmlFor="page-spa" className="text-sm font-medium">Single-page app</Label>
                <p className="mt-1 text-xs text-muted-foreground">Serve index.html for extensionless paths that match no file.</p>
              </div>
              <Switch id="page-spa" checked={page.spa} disabled={update.isPending} onCheckedChange={(spa) => update.mutate({ spa })} />
            </div>
            <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <Label htmlFor="page-enabled" className="text-sm font-medium">Serve this page</Label>
                <p className="mt-1 text-xs text-muted-foreground">While off, every request answers 503.</p>
              </div>
              <Switch id="page-enabled" checked={page.enabled} disabled={update.isPending} onCheckedChange={(enabled) => update.mutate({ enabled })} />
            </div>
          </div>
        </Card>
      </div>

      <section className="min-w-0 border bg-card">
        <div className="border-b p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-base font-medium">Upload files</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sync a build directory into the volume. Files are live immediately; there are no versions.</p>
        </div>
        <div className="grid gap-4 p-4 sm:p-5">
          {volume ? (
            <>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Endpoint</p>
                <CopyText value={endpoint} label="S3 endpoint" />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Upload a build</p>
                <div className="flex min-w-0 items-start gap-2">
                  <code className="min-w-0 break-all bg-muted/40 px-3 py-2 font-mono text-xs">{sync}</code>
                  <CopyButton value={sync} label="Copy" />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Everything in this volume is public to anyone with the address, including files you sync by mistake such as <span className="font-mono">.env</span> or <span className="font-mono">.git/</span>. The volume’s S3 address stays readable after this page is deleted.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Connect a volume to get the upload command.</p>
          )}
        </div>
      </section>

      <section className="min-w-0 gap-4 border border-destructive/30 bg-destructive/3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">Delete this page</h2>
          <p className="mt-1 text-sm text-muted-foreground">The volume and its public S3 access stay. Deleting stops the site immediately.</p>
        </div>
        <div className="shrink-0">
          <Button variant="destructive" disabled={remove.isPending} onClick={() => setDeleting(true)}><Trash2 /> Delete page</Button>
        </div>
      </section>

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

function Card({ title, icon: Icon, description, children }: { title: string; icon: typeof Cloud; description: string; children: ReactNode }) {
  return (
    <section className="min-w-0 border bg-card">
      <div className="border-b p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-medium"><Icon className="size-4 text-primary" />{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

function VolumePicker({ ns, page, volumes, pending, onChange }: { ns: string; page: Page; volumes: Volume[]; pending: boolean; onChange: (volume: string) => void }) {
  const eligible = volumes.filter((v) => v.region === page.region && v.s3 && v.public && !v.service && v.desired_state !== "deleted");
  const current = volumes.find((v) => v.id === page.volume);
  const options = current && !eligible.includes(current) ? [current, ...eligible] : eligible;
  return (
    <div className="grid gap-3">
      {page.volume ? (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume: current?.name ?? page.volume_name }} search={{ path: "" }} className="truncate font-mono text-sm hover:underline">{page.volume_name || page.volume}</Link>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => onChange("")}>Disconnect</Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No volume connected. Choose a public volume in this region.</p>
      )}
      <div className="grid gap-1.5">
        <Label>{page.volume ? "Replace the volume" : "Connect a volume"}</Label>
        <Select value={page.volume || undefined} onValueChange={onChange} disabled={pending || options.length === 0}>
          <SelectTrigger className="w-full"><SelectValue placeholder={options.length ? "Choose a volume" : "No eligible volume"} /></SelectTrigger>
          <SelectContent>
            {options.map((v) => <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">Only public standalone volumes in {page.region_name} can be served.</p>
      </div>
    </div>
  );
}
