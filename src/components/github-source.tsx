import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, ExternalLink, GitBranch, Lock, RefreshCw, Search, Tag } from "lucide-react";
import { useGitHubConnections, useGitHubRefs, useGitHubRepositories, type GitHubRepository, type GitHubSelection } from "@/lib/github";
import { GitHubMark } from "@/components/github-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * The GitHub side of the Repository source. Setup (connect and install) lives in Settings →
 * Integrations; once that is done, this is a repository shelf with a branch picker.
 */
export function GitHubSource({ ns, nsId, selection, onSelection, ref, onRefChange, large, workDir, onWorkDirChange }: {
  ns: string;
  nsId?: string;
  selection: GitHubSelection | null;
  onSelection: (selection: GitHubSelection | null) => void;
  ref: string;
  onRefChange: (ref: string) => void;
  large?: boolean;
  workDir?: string;
  onWorkDirChange?: (value: string) => void;
}) {
  const connections = useGitHubConnections(nsId);
  const live = (connections.data?.items ?? []).filter((c) => c.live);
  // Browsing repositories is a writer-level read; don't send viewers down a 403 path.
  const writable = connections.data?.write !== false;
  const repositories = useGitHubRepositories(nsId, live.length > 0 && writable);
  const refs = useGitHubRefs(nsId, selection?.repoId, writable);
  const headingRef = useRef<HTMLSpanElement>(null);
  const previousSelection = useRef(selection);
  useEffect(() => {
    // Selecting a repository unmounts the clicked button; move focus to the selected
    // card's heading instead of dropping it on <body>.
    if (selection && !previousSelection.current) headingRef.current?.focus({ preventScroll: true });
    previousSelection.current = selection;
  }, [selection]);
  const [search, setSearch] = useState("");
  const settings = `/app/ns/${encodeURIComponent(ns)}/settings/integrations`;
  const settingsLink = <Button type="button" variant="outline" size="sm" asChild><a href={settings} target="_blank" rel="noreferrer">Open GitHub settings<ExternalLink /></a></Button>;

  const installations = repositories.data?.installations ?? [];
  const allRepositories = useMemo(() => installations.flatMap((installation) => installation.repositories), [installations]);
  const needle = search.trim().toLowerCase();
  const groups = useMemo(() => installations.map((installation) => ({
    installation,
    rows: installation.repositories.filter((repo) => !needle || repo.full_name.toLowerCase().includes(needle)),
  })).filter((group) => group.rows.length > 0), [installations, needle]);
  const total = allRepositories.length;
  const shown = groups.reduce((count, group) => count + group.rows.length, 0);
  const accountLabel = installations.length === 1 ? installations[0].account_login : `${installations.length} accounts`;

  // An existing selection renders from the service's own fields even when picker data is
  // unavailable (revoked connection, failed refs load): branch and working directory must
  // stay visible. The early states below are only for choosing a repository.
  if ((!nsId || connections.isPending) && !selection) return <PickerSkeleton />;
  if (!selection && connections.data && !writable) {
    return <Notice icon={<CircleAlert className="size-4.5" />} title="Only namespace writers can browse GitHub repositories">
      Ask a namespace writer to create or change a GitHub service.
    </Notice>;
  }
  if (!selection && connections.isError) {
    return <Notice icon={<CircleAlert className="size-4.5" />} title="GitHub connections couldn’t be loaded" action={<Button type="button" variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button>}>
      Check your connection and try again.
    </Notice>;
  }
  if (!selection && !connections.data?.available) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="GitHub isn’t configured on this platform yet">
      Use the Git source instead, or ask the operator to finish the GitHub App setup.
    </Notice>;
  }
  if (!selection && live.length === 0) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="Connect GitHub in Settings" action={settingsLink}>
      Settings → Integrations connects your account and installs the App once. Then return here and choose a repository.
    </Notice>;
  }
  if (!selection && repositories.isPending) return <PickerSkeleton />;
  if (!selection && repositories.isError) {
    return <Notice icon={<CircleAlert className="size-4.5" />} title="Repositories couldn’t be loaded" action={<Button type="button" variant="outline" size="sm" onClick={() => void repositories.refetch()}>Retry</Button>}>
      Check the App installation and try again.
    </Notice>;
  }
  if (!selection && installations.length === 0) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="Install the GitHub App in Settings" action={<>
      <Button type="button" variant="ghost" size="sm" onClick={() => void repositories.refetch()}><RefreshCw />Refresh</Button>
      {settingsLink}
    </>}>
      The account is connected, but the App isn’t installed yet. Install it once in Settings → Integrations, then return here.
    </Notice>;
  }
  if (!selection && allRepositories.length === 0) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="No repositories are available" action={<>
      <Button type="button" variant="ghost" size="sm" onClick={() => void repositories.refetch()}><RefreshCw />Refresh</Button>
      {settingsLink}
    </>}>
      The App is installed, but it can’t read any repositories yet. Add repositories to the installation in Settings → Integrations.
    </Notice>;
  }

  if (selection) {
    const installation = installations.find((item) => item.id === selection.installation);
    const selectedRepo = allRepositories.find((repo) => repo.id === selection.repoId);
    const owner = selection.fullName.split("/")[0] ?? "";
    const name = selection.fullName.split("/").slice(1).join("/") || selection.fullName;
    const branches = refs.data?.branches ?? [];
    const tags = refs.data?.tags ?? [];
    const tagOptions = tags.filter((tag) => !branches.includes(tag));
    const unlistedRef = !!ref && !branches.includes(ref) && !tags.includes(ref);
    return <div className="border bg-card">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className={cn("pixel-corners flex size-10 shrink-0 items-center justify-center overflow-hidden font-mono text-sm font-semibold", installation?.avatar_url ? "bg-muted" : "bg-primary text-primary-foreground")} aria-hidden>
          {installation?.avatar_url ? <img src={installation.avatar_url} alt="" className="size-full object-cover" /> : owner.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span ref={headingRef} tabIndex={-1} className="truncate font-mono text-sm font-semibold outline-none"><span className="text-muted-foreground">{owner}/</span>{name}</span>
            {selectedRepo?.private && <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground"><Lock className="size-2.5" />Private</span>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Default branch <span className="font-mono text-foreground">{selection.defaultBranch}</span></p>
        </div>
        <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => { onSelection(null); onRefChange(""); }}>Change repository</Button>
      </div>
      <div className={cn("grid gap-3 px-4 pt-3 pb-4", onWorkDirChange && "sm:grid-cols-2")}>
        <div className="grid min-w-0 content-start gap-1.5">
          <Label htmlFor="github-ref" className="inline-flex items-center gap-1.5"><GitBranch className="size-3.5 text-muted-foreground" />Branch or tag</Label>
          <Select value={ref || "*default*"} onValueChange={(value) => onRefChange(value === "*default*" ? "" : value)} disabled={!writable || refs.isPending || refs.isError}>
            <SelectTrigger id="github-ref" size={large ? "lg" : "default"} className="w-full font-mono">
              <SelectValue placeholder={refs.isPending ? "Loading refs…" : "Choose a branch or tag"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="*default*">Follow default branch ({selection.defaultBranch})</SelectItem>
              {unlistedRef && !refs.isPending && <SelectItem value={ref}>{ref} (current)</SelectItem>}
              {branches.length > 0 && <SelectGroup>
                <SelectLabel>Branches</SelectLabel>
                {branches.map((branch) => <SelectItem key={`branch-${branch}`} value={branch}><GitBranch className="text-muted-foreground" /><span className="font-mono">{branch}</span></SelectItem>)}
              </SelectGroup>}
              {tagOptions.length > 0 && <SelectGroup>
                <SelectLabel>Tags</SelectLabel>
                {tagOptions.map((tag) => <SelectItem key={`tag-${tag}`} value={tag}><Tag className="text-muted-foreground" /><span className="font-mono">{tag}</span></SelectItem>)}
              </SelectGroup>}
            </SelectContent>
          </Select>
          {refs.isError && <button type="button" className="w-fit text-[11px] text-destructive underline-offset-2 hover:underline" onClick={() => void refs.refetch()}>Refs couldn’t be loaded. Retry</button>}
        </div>
        {onWorkDirChange && <div className="grid min-w-0 content-start gap-1.5">
          <Label htmlFor="github-workdir">Working directory</Label>
          <Input
            id="github-workdir"
            className={cn("font-mono", large && "h-11")}
            placeholder="/"
            value={workDir ?? ""}
            onChange={(e) => onWorkDirChange(e.target.value)}
            spellCheck={false}
          />
        </div>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 px-4 pb-3 text-[11px] text-muted-foreground">
        {!writable && <span className="mr-auto">Only namespace writers can change the repository or branch.</span>}
        <a className="inline-flex items-center gap-1 hover:text-foreground" href={settings} target="_blank" rel="noreferrer">Manage access<ExternalLink className="size-3" /></a>
      </div>
    </div>;
  }

  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium">Choose a repository</h3>
          <span className="text-[11px] text-muted-foreground">{total} repos</span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">Connected to {accountLabel} through the GitHub App.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => void repositories.refetch()} disabled={repositories.isFetching}>
          <RefreshCw className={cn("size-3.5", repositories.isFetching && "animate-spin")} />Refresh
        </Button>
        <Button type="button" variant="outline" size="sm" asChild><a href={settings} target="_blank" rel="noreferrer">Manage access<ExternalLink /></a></Button>
      </div>
    </div>
    <div className="relative max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input className="h-9 pl-9" placeholder="Search repositories" value={search} onChange={(e) => setSearch(e.target.value)} spellCheck={false} aria-label="Search repositories" />
    </div>
    <div className="max-h-[26rem] overflow-y-auto">
      {shown === 0 ? <div className="flex flex-col items-center gap-2 py-10 text-center">
        <p className="text-sm font-medium">No repositories match</p>
        <p className="max-w-sm text-xs text-muted-foreground">Try a different search.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button>
      </div> : <div className="flex flex-col gap-4">
        {groups.map(({ installation, rows }) => <section key={installation.id}>
          <header className="sticky top-0 z-10 flex items-center gap-2 bg-card px-2 pt-1 pb-2">
            {installation.avatar_url
              ? <img src={installation.avatar_url} alt="" className="pixel-corners-sm size-5 shrink-0 bg-muted" />
              : <span className="pixel-corners-sm flex size-5 shrink-0 items-center justify-center bg-muted/30"><GitHubMark className="size-3" /></span>}
            <span className="min-w-0 truncate font-mono text-xs font-medium">{installation.account_login}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{rows.length}{needle ? ` of ${installation.repositories.length}` : ""} {rows.length === 1 ? "repo" : "repos"}</span>
          </header>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
            {rows.map((repo) => <RepoItem
              key={repo.id}
              repo={repo}
              onSelect={() => {
                onSelection({ installation: installation.id, repoId: repo.id, fullName: repo.full_name, defaultBranch: repo.default_branch });
                onRefChange("");
              }}
            />)}
          </div>
        </section>)}
      </div>}
    </div>
    {installations.some((installation) => installation.truncated) && <p className="text-xs text-warning">More than 1,000 repositories are available in one installation. Use GitHub to narrow the App’s access.</p>}
    <p className="text-[11px] text-muted-foreground"><span className="font-mono text-foreground">{shown}</span>{needle ? <> of <span className="font-mono text-foreground">{total}</span></> : null} repositories</p>
  </div>;
}

function RepoItem({ repo, onSelect }: { repo: GitHubRepository; onSelect: () => void }) {
  const name = repo.full_name.split("/").slice(1).join("/") || repo.full_name;
  return <button type="button" onClick={onSelect} title={repo.full_name} aria-label={repo.private ? `${repo.full_name}, private` : repo.full_name} className="w-full min-w-0 border bg-background px-2.5 py-2 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40">
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate font-mono text-[13px] font-medium">{name}</span>
      {repo.private && <Lock className="size-3 shrink-0 text-muted-foreground" aria-hidden />}
    </span>
    <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><GitBranch className="size-3 shrink-0" />{repo.default_branch}</span>
  </button>;
}

function PickerSkeleton() {
  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-2"><Skeleton className="h-3 w-40 max-w-full" /><Skeleton className="h-3 w-64 max-w-full" /></div>
      <Skeleton className="h-8 w-48" />
    </div>
    <Skeleton className="h-9 w-full max-w-md" />
    <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
      {Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-12" />)}
    </div>
  </div>;
}

function Notice({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col gap-4 border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex min-w-0 items-start gap-3">
      <span className="pixel-corners flex size-9 shrink-0 items-center justify-center border bg-muted/30 text-muted-foreground" aria-hidden>{icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </div>
    {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
  </div>;
}
