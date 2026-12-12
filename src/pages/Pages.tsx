import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, Globe, Plus } from "lucide-react";
import { currentUser, pb, type MemberInfo, type Page, type PageStatus, type Volume } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";
import { EmptyPanel, PageHeader } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { RegionName, useRegions } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** The pages of a namespace, by name. */
export function usePages(nsId?: string) {
  return useQuery({
    queryKey: ["pages", nsId],
    enabled: !!nsId,
    refetchInterval: 60_000,
    queryFn: () => pb.collection("pages").getFullList<Page>({ filter: pb.filter("namespace = {:n}", { n: nsId }), sort: "name" }),
  });
}

/** Refreshes pages and the volume pickers when a page or one of the namespace's volumes changes; a page's status follows its volume. */
export function usePagesRealtime(nsId?: string) {
  useRealtimeInvalidation([
    {
      collection: "pages",
      topic: "*",
      fields: "id,namespace",
      match: (record) => record.namespace === nsId,
      keys: [["pages", nsId], ["page-for-volume"]],
    },
    {
      collection: "volumes",
      topic: "*",
      fields: "id,namespace",
      match: (record) => record.namespace === nsId,
      keys: [["pages", nsId], ["volumes", nsId]],
      debounceMs: 2000,
    },
  ], !!nsId);
}

/** Whether the signed-in user can change pages in this namespace; viewers can only read. */
export function usePagesWriter(nsId?: string) {
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  return !!role && role !== "viewer";
}

/** Volumes a page can serve: public standalone S3 volumes in the region, not already connected to another page. */
export function eligibleVolumes(volumes: Volume[], pages: Page[], region: string | undefined, exceptPage?: string) {
  const used = new Set(pages.filter((p) => p.id !== exceptPage && p.volume).map((p) => p.volume));
  return volumes.filter((v) => v.region === region && v.s3 && v.public && !v.service && v.desired_state !== "deleted" && !used.has(v.id));
}

/** A page's status, with the console's label and tone for each one. */
export const pageStatus: Record<PageStatus, { label: string; tone: string }> = {
  ready: { label: "Ready", tone: "bg-success" },
  disabled: { label: "Disabled", tone: "bg-muted-foreground" },
  needs_direct_s3: { label: "Static sites off", tone: "bg-destructive" },
  unconfigured: { label: "No volume", tone: "bg-warning" },
  volume_unavailable: { label: "Volume unavailable", tone: "bg-warning" },
  volume_wrong_region: { label: "Wrong region", tone: "bg-destructive" },
  volume_in_use: { label: "Volume in use", tone: "bg-destructive" },
  needs_s3: { label: "S3 off", tone: "bg-warning" },
  needs_public: { label: "Volume not public", tone: "bg-warning" },
  namespace_restricted: { label: "No credits", tone: "bg-destructive" },
};

export function PageState({ page, detail }: { page: Page; detail?: boolean }) {
  const status = pageStatus[page.status];
  if (detail) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-xs", page.status === "ready" ? "text-foreground" : "text-muted-foreground")}>
        <span className={cn("size-2", status.tone)} aria-hidden />
        {status.label}
        {page.status_reason && <span className="text-muted-foreground">· {page.status_reason}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("size-2", status.tone)} aria-hidden />
      {status.label}
    </span>
  );
}

/** A page host as a link only when it is actually serving. */
export function PageURL({ page }: { page: Page }) {
  if (!page.url) return <span className="text-xs text-muted-foreground">Unavailable</span>;
  if (page.status !== "ready") return <span className="break-all font-mono text-xs text-muted-foreground">{page.host}</span>;
  return (
    <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 break-all font-mono text-xs hover:underline">
      {page.host}
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

export function PagesPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/pages" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const pages = usePages(nsId);
  usePagesRealtime(nsId);
  const writer = usePagesWriter(nsId);
  const usage = useNamespaceUsage(nsId);
  const regions = useRegions();
  const limit = usage.data?.limits.pages;
  const used = usage.data?.used.pages ?? pages.data?.length ?? 0;
  const atLimit = limit !== undefined && used >= limit;
  const pageRegions = (regions.data ?? []).filter((r) => !!r.pages_domain);
  const canCreate = writer && !!nsId && pages.isSuccess && usage.isSuccess && !atLimit && pageRegions.length > 0;

  return (
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader className="min-w-0 flex-1 basis-80" title="Pages" description="Public static site hosting." />
        <div className="flex shrink-0 flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-3">
            {usage.data && <span className="text-xs text-muted-foreground">{limit === undefined ? `${used} pages · no limit` : `${used} of ${limit} pages`}</span>}
            {canCreate ? (
              <Button size="sm" asChild><Link to="/ns/$ns/pages/new" params={{ ns }}><Plus /> New page</Link></Button>
            ) : (
              <Button size="sm" disabled><Plus /> New page</Button>
            )}
          </div>
          {!writer && <p className="text-xs text-muted-foreground">Only owners, admins, and developers can create pages.</p>}
          {atLimit && <p className="text-xs text-muted-foreground">Page limit reached</p>}
          {!atLimit && pages.isSuccess && regions.isSuccess && pageRegions.length === 0 && <p className="text-xs text-muted-foreground">No region offers Pages yet.</p>}
          {usage.isError && <p role="alert" className="text-xs text-destructive">Page limits couldn’t be loaded. <button className="underline" onClick={() => void usage.refetch()}>Retry</button></p>}
        </div>
      </div>

      {namespace.isError || pages.isError || regions.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          Pages couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void pages.refetch(); void regions.refetch(); }}>Retry</Button>
        </div>
      ) : !nsId || pages.isLoading ? (
        <Skeleton className="h-44" />
      ) : pages.data?.length ? (
        <div className={listFrame}>
          <div aria-hidden className={cn("hidden items-center gap-4 lg:grid", listHeader, "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_10rem_4rem_7rem_auto]")}>
            <span>Page</span>
            <span>Address</span>
            <span>Volume</span>
            <span>Status</span>
            <span>SPA</span>
            <span>Updated</span>
            <span className="size-4" />
          </div>
          <div className="divide-y">
            {pages.data.map((page) => <PageRow key={page.id} ns={ns} page={page} />)}
          </div>
        </div>
      ) : (
        <EmptyPanel icon={Globe} title="No pages yet" description="A page publishes a public volume as a website: upload a build with aws s3 sync, and it is live immediately.">
          {canCreate && <Button asChild><Link to="/ns/$ns/pages/new" params={{ ns }}><Plus /> New page</Link></Button>}
        </EmptyPanel>
      )}

    </div>
  );
}

function updatedText(value: string) {
  const date = new Date(value.replace(" ", "T") + "Z");
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function PageRow({ ns, page }: { ns: string; page: Page }) {
  return (
    <div className="group relative grid items-center gap-4 p-4 transition-colors hover:bg-muted/20 sm:px-5 grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_10rem_4rem_7rem_auto]">
      <div className="flex min-w-0 items-center gap-3">
        <IconTile icon={Globe} />
        <div className="min-w-0">
          <h3 className="truncate font-mono text-sm font-medium" title={page.name}>
            <Link to="/ns/$ns/pages/$page" params={{ ns, page: page.name }} className="group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{page.name}</Link>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><RegionName name={page.region_name} className="text-xs text-muted-foreground" /></div>
        </div>
      </div>
      <div className="min-w-0 col-start-1 lg:col-auto"><PageURL page={page} /></div>
      <div className="min-w-0 col-start-1 text-xs lg:col-auto">{page.volume_name ? <span className="font-mono">{page.volume_name}</span> : <span className="text-muted-foreground">Not connected</span>}</div>
      <div className="min-w-0 col-start-1 lg:col-auto"><PageState page={page} /></div>
      <div className="hidden text-xs lg:block">{page.spa ? "On" : "Off"}</div>
      <div className="hidden text-xs text-muted-foreground lg:block">{updatedText(page.updated)}</div>
      <ChevronRight aria-hidden className="col-start-2 row-start-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground lg:col-auto lg:row-auto" />
    </div>
  );
}
