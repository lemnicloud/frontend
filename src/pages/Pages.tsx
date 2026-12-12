import { HostLink, useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useRealtimeInvalidation } from "@/hooks/use-realtime";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ExternalLink, Globe, HardDrive, Plus } from "lucide-react";
import { currentUser, pb, type CustomDomain, type MemberInfo, type Page, type PageStatus, type Region, type Volume } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listFrame, listHeader } from "@/components/list";
import { EmptyPanel, PageHeader } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { RegionLabel, RegionName, useRegions } from "@/components/service-controls";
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
    {
      // Page domains change status as DNS and HTTPS checks run.
      collection: "domains",
      topic: "*",
      fields: "id,namespace,page",
      match: (record) => record.namespace === nsId && !!record.page,
      keys: [["domains", "page"]],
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

/** The namespace's page domains, for the list's redirect target. */
export function usePageDomains(nsId?: string) {
  return useQuery({
    queryKey: ["domains", "page", nsId],
    enabled: !!nsId,
    refetchInterval: 60_000,
    queryFn: () => pb.collection("domains").getFullList<CustomDomain>({ filter: pb.filter('namespace = {:n} && page != ""', { n: nsId }), sort: "hostname" }),
  });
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
  const domains = usePageDomains(nsId);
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
          <div aria-hidden="true" className={cn("hidden gap-5 xl:grid", pageGrid, listHeader, "pr-12")}><span>Page</span><span>Status</span><span>Volume</span><span>Region</span><span>Updated</span></div>
          <ul className="divide-y">
            {pages.data.map((page) => <PageRow key={page.id} ns={ns} page={page} region={regions.data?.find((r) => r.id === page.region)} redirect={(domains.data ?? []).find((d) => d.page === page.id && d.redirect_default)} />)}
          </ul>
        </div>
      ) : (
        <EmptyPanel icon={Globe} title="No pages yet" description="A page publishes a public volume as a website: upload a build with aws s3 sync, and it is live immediately.">
          {canCreate && <Button asChild><Link to="/ns/$ns/pages/new" params={{ ns }}><Plus /> New page</Link></Button>}
        </EmptyPanel>
      )}

    </div>
  );
}

const pageGrid = "xl:grid-cols-[minmax(0,1.3fr)_8rem_minmax(0,1fr)_9rem_10rem]";

function PageRow({ ns, page, region, redirect }: { ns: string; page: Page; region?: Region; redirect?: CustomDomain }) {
  const host = redirect?.hostname ?? page.host;
  const href = redirect ? (page.status === "ready" && redirect.status === "ready" ? `https://${redirect.hostname}` : undefined) : page.url;
  return (
    // The name's link covers the row, so the whole row opens the page; the address link sits above it.
    <li className={cn("group relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-4 p-4 pr-11 transition-colors hover:bg-muted/20 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] xl:py-5 xl:pr-12 xl:pl-5", pageGrid)}>
      <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
        <IconTile icon={Globe} />
        <div className="min-w-0">
          <Link to="/ns/$ns/pages/$page" params={{ ns, page: page.name }} className="block truncate font-mono text-sm font-medium group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset">{page.name}</Link>
          <div className="mt-1">{host ? <HostLink host={host} href={href} /> : <p className="text-xs text-muted-foreground">No address</p>}</div>
        </div>
      </div>
      <div><PageState page={page} /></div>
      <div className="col-span-2 min-w-0 sm:col-span-1 xl:col-auto">
        <div className="flex min-w-0 items-center gap-1.5 text-xs"><HardDrive className="size-3.5 shrink-0 text-muted-foreground" />{page.volume_name ? <span className="truncate font-mono">{page.volume_name}</span> : <span className="text-muted-foreground">Not connected</span>}</div>
      </div>
      <div className="min-w-0 text-xs">{region ? <RegionLabel region={region} className="max-w-full" /> : page.region_name ? <RegionName name={page.region_name} className="max-w-full" /> : <span className="text-muted-foreground">—</span>}</div>
      <div className="min-w-0 text-right text-xs text-muted-foreground sm:text-left">{timeAgo(page.updated)}</div>
      <ChevronRight aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground xl:right-5" />
    </li>
  );
}
