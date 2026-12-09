import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronRight, CircleAlert, ExternalLink, GitBranch, Lock, RefreshCw, Search } from "lucide-react";
import { useGitHubConnections, useGitHubRefs, useGitHubRepositories, type GitHubRepository, type GitHubSelection } from "@/lib/github";
import { GitHubMark } from "@/components/github-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Visibility = "all" | "private" | "public";

/**
 * The GitHub side of the Repository source. Setup (connect and install) lives in Settings →
 * Integrations; once that is done, this is a repository shelf with a branch picker.
 */
export function GitHubSource({ ns, nsId, selection, onSelection, ref, onRefChange, large }: {
  ns: string;
  nsId?: string;
  selection: GitHubSelection | null;
  onSelection: (selection: GitHubSelection | null) => void;
  ref: string;
  onRefChange: (ref: string) => void;
  large?: boolean;
}) {
  const connections = useGitHubConnections(nsId);
  const live = (connections.data?.items ?? []).filter((c) => c.live);
  const repositories = useGitHubRepositories(nsId, live.length > 0);
  const refs = useGitHubRefs(nsId, selection?.repoId);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Visibility>("all");
  const settings = `/app/ns/${encodeURIComponent(ns)}/settings/integrations`;
  const settingsLink = <Button type="button" variant="outline" size="sm" asChild><a href={settings} target="_blank" rel="noreferrer">Open GitHub settings<ExternalLink /></a></Button>;

  const installations = repositories.data?.installations ?? [];
  const allRepositories = useMemo(() => installations.flatMap((installation) => installation.repositories), [installations]);
  const needle = search.trim().toLowerCase();
  const groups = useMemo(() => installations.map((installation) => ({
    installation,
    rows: installation.repositories.filter((repo) => {
      if (filter === "private" && !repo.private) return false;
      if (filter === "public" && repo.private) return false;
      return !needle || repo.full_name.toLowerCase().includes(needle);
    }),
  })).filter((group) => group.rows.length > 0), [installations, filter, needle]);
  const total = allRepositories.length;
  const privateCount = allRepositories.filter((repo) => repo.private).length;
  const shown = groups.reduce((count, group) => count + group.rows.length, 0);
  const counts: Record<Visibility, number> = { all: total, private: privateCount, public: total - privateCount };
  const accountLabel = installations.length === 1 ? installations[0].account_login : `${installations.length} accounts`;

  if (!nsId || connections.isPending) return <PickerSkeleton />;
  if (connections.isError) {
    return <Notice icon={<CircleAlert className="size-4.5" />} title="GitHub connections couldn’t be loaded" action={<Button type="button" variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button>}>
      Check your connection and try again.
    </Notice>;
  }
  if (!connections.data?.available) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="GitHub isn’t configured on this platform yet">
      Use the Git source instead, or ask the operator to finish the GitHub App setup.
    </Notice>;
  }
  if (live.length === 0) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="Connect GitHub in Settings" action={settingsLink}>
      Settings → Integrations connects your account and installs the App once. Then return here and choose a repository.
    </Notice>;
  }
  if (repositories.isPending) return <PickerSkeleton />;
  if (repositories.isError) {
    return <Notice icon={<CircleAlert className="size-4.5" />} title="Repositories couldn’t be loaded" action={<Button type="button" variant="outline" size="sm" onClick={() => void repositories.refetch()}>Retry</Button>}>
      Check the App installation and try again.
    </Notice>;
  }
  if (installations.length === 0) {
    return <Notice icon={<GitHubMark className="size-4.5" />} title="Install the GitHub App in Settings" action={<>
      <Button type="button" variant="ghost" size="sm" onClick={() => void repositories.refetch()}><RefreshCw />Refresh</Button>
      {settingsLink}
    </>}>
      The account is connected, but the App isn’t installed yet. Install it once in Settings → Integrations, then return here.
    </Notice>;
  }
  if (allRepositories.length === 0) {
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
    const chips = Array.from(new Set([selection.defaultBranch, ...branches])).filter(Boolean).slice(0, 6);
    return <div className="border bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-primary/25 bg-primary/5 px-4 py-3">
        <span className="relative shrink-0">
          <span className={cn("pixel-corners flex size-10 items-center justify-center overflow-hidden border font-mono text-sm font-semibold", installation?.avatar_url ? "bg-muted" : "bg-primary text-primary-foreground")} aria-hidden>
            {installation?.avatar_url ? <img src={installation.avatar_url} alt="" className="size-full object-cover" /> : owner.slice(0, 1).toUpperCase()}
          </span>
          <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center bg-primary text-primary-foreground ring-2 ring-background"><Check className="size-2.5" /></span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate font-mono text-sm font-semibold"><span className="text-muted-foreground">{owner}/</span>{name}</span>
            {selectedRepo?.private && <span className="inline-flex shrink-0 items-center gap-1 border bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground"><Lock className="size-2.5" />Private</span>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Default branch <span className="font-mono text-foreground">{selection.defaultBranch}</span></p>
        </div>
        <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => { onSelection(null); onRefChange(""); }}>Change repository</Button>
      </div>
      <div className="grid gap-2.5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="github-ref" className="inline-flex items-center gap-1.5"><GitBranch className="size-3.5 text-muted-foreground" />Branch or tag</Label>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            {refs.isError
              ? <button type="button" className="text-destructive underline-offset-2 hover:underline" onClick={() => void refs.refetch()}>Refs couldn’t be loaded. Retry</button>
              : <span>{refs.isPending ? "Loading refs…" : `${branches.length} ${branches.length === 1 ? "branch" : "branches"} · ${tags.length} ${tags.length === 1 ? "tag" : "tags"}`}</span>}
            {ref && <button type="button" className="text-foreground underline-offset-2 hover:underline" onClick={() => onRefChange("")}>Use default</button>}
          </div>
        </div>
        <div className="relative">
          <GitBranch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="github-ref"
            className={cn("pr-20 pl-9 font-mono", large && "h-11")}
            list="github-refs"
            value={ref}
            placeholder={`Default branch (${selection.defaultBranch})`}
            onChange={(e) => onRefChange(e.target.value)}
            spellCheck={false}
          />
          {!ref && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">default</span>}
        </div>
        <datalist id="github-refs">
          {branches.map((branch) => <option key={`b-${branch}`} value={branch} />)}
          {tags.map((tag) => <option key={`t-${tag}`} value={tag} />)}
        </datalist>
        {chips.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] text-muted-foreground">Branches</span>
          {chips.map((branch) => {
            const active = branch === selection.defaultBranch ? !ref || ref === branch : ref === branch;
            return <button
              key={branch}
              type="button"
              onClick={() => onRefChange(branch === selection.defaultBranch ? "" : branch)}
              className={cn("border px-1.5 py-0.5 font-mono text-[11px] transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:border-foreground/20 hover:text-foreground")}
            >{branch}</button>;
          })}
        </div>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <span>Leave empty to follow <span className="font-mono text-foreground">{selection.defaultBranch}</span>.</span>
        <a className="inline-flex items-center gap-1 hover:text-foreground" href={settings} target="_blank" rel="noreferrer">Manage access<ExternalLink className="size-3" /></a>
      </div>
    </div>;
  }

  return <div className="border bg-card">
    <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
      <span className="pixel-corners flex size-9 shrink-0 items-center justify-center border bg-muted/30" aria-hidden><GitHubMark className="size-4.5" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium">Choose a repository</h3>
          <span className="border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{total} repos</span>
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
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/10 px-4 py-2.5">
      <div className="relative min-w-44 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-9 pl-9" placeholder="Search repositories" value={search} onChange={(e) => setSearch(e.target.value)} spellCheck={false} aria-label="Search repositories" />
      </div>
      <div role="radiogroup" aria-label="Repository visibility" className="pixel-corners inline-flex h-9 shrink-0 border p-0.5">
        {(["all", "private", "public"] as const).map((value) => {
          const active = filter === value;
          return <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setFilter(value)}
            className={cn("inline-flex items-center gap-1.5 px-2.5 text-[11px] transition-colors", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {value === "private" && <Lock className="size-3" />}
            <span className="capitalize">{value}</span>
            <span className={cn("font-mono text-[10px]", active ? "text-primary-foreground/70" : "text-muted-foreground/70")}>{counts[value]}</span>
          </button>;
        })}
      </div>
    </div>
    <div className="max-h-[26rem] overflow-y-auto">
      {shown === 0 ? <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        <span className="pixel-corners flex size-9 items-center justify-center border bg-muted/30 text-muted-foreground" aria-hidden><Search className="size-4.5" /></span>
        <p className="mt-1 text-sm font-medium">No repositories match</p>
        <p className="max-w-sm text-xs text-muted-foreground">Try a different search or visibility filter.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</Button>
      </div> : <div className="flex flex-col gap-4 p-3">
        {groups.map(({ installation, rows }) => <section key={installation.id}>
          <header className="mb-2 flex items-center gap-2 px-1">
            {installation.avatar_url
              ? <img src={installation.avatar_url} alt="" className="pixel-corners-sm size-5 shrink-0 bg-muted" />
              : <span className="pixel-corners-sm flex size-5 shrink-0 items-center justify-center border bg-muted/30"><GitHubMark className="size-3" /></span>}
            <span className="min-w-0 truncate font-mono text-xs font-medium">{installation.account_login}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">{rows.length} of {installation.repositories.length}</span>
            <span className="ml-1 h-px flex-1 bg-border" aria-hidden />
          </header>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
            {rows.map((repo) => <RepoCard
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
    {installations.some((installation) => installation.truncated) && <p className="border-t bg-warning/10 px-4 py-2 text-xs text-warning">More than 1,000 repositories are available in one installation. Use GitHub to narrow the App’s access.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
      <span><span className="font-mono text-foreground">{shown}</span> of <span className="font-mono text-foreground">{total}</span> repositories</span>
      <span>Showing repositories the connected people can read.</span>
    </div>
  </div>;
}

function RepoCard({ repo, onSelect }: { repo: GitHubRepository; onSelect: () => void }) {
  const name = repo.full_name.split("/").slice(1).join("/") || repo.full_name;
  const initial = (name.replace(/[^a-z0-9]/gi, "")[0] ?? "?").toUpperCase();
  return <button type="button" onClick={onSelect} title={repo.full_name} className="group flex min-w-0 items-center gap-2.5 border bg-background px-2.5 py-2 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40">
    <span className="pixel-corners flex size-8 shrink-0 items-center justify-center border bg-muted/40 font-mono text-[11px] font-semibold text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary" aria-hidden>{initial}</span>
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-1.5">
        <span className="truncate font-mono text-[13px] font-medium">{name}</span>
        {repo.private && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Private" />}
      </span>
      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground"><GitBranch className="size-3 shrink-0" />{repo.default_branch}</span>
    </span>
    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
  </button>;
}

function PickerSkeleton() {
  return <div className="border bg-card p-4">
    <div className="flex items-center gap-3">
      <Skeleton className="size-9" />
      <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-3 w-40 max-w-full" /><Skeleton className="h-3 w-64 max-w-full" /></div>
    </div>
    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><Skeleton className="h-9" /><Skeleton className="hidden h-9 w-48 sm:block" /></div>
    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
      {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-[3.25rem]" />)}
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
