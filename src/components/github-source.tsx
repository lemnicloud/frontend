import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, GitBranch, Loader2, Lock, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { pb } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { useGitHubConnections, useGitHubRefs, useGitHubRepositories, type GitHubSelection } from "@/lib/github";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The GitHub side of the Repository source. It lists repositories from the namespace's live
 * App installations and reports the selected installation/repository to the form.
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
  const qc = useQueryClient();
  const connections = useGitHubConnections(nsId);
  const live = (connections.data?.items ?? []).filter((c) => c.live);
  const repositories = useGitHubRepositories(nsId, live.length > 0);
  const refs = useGitHubRefs(nsId, selection?.repoId);
  const [search, setSearch] = useState("");
  const [waiting, setWaiting] = useState(false);
  const popup = useRef<Window | null>(null);
  const connect = useMutation({
    mutationFn: () => pb.send<{ url: string }>(`/api/namespaces/${nsId}/github/connections`, { method: "POST" }),
    onSuccess: ({ url }) => { if (popup.current) popup.current.location.href = url; },
    onError: () => { popup.current?.close(); setWaiting(false); },
  });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup.current || event.data?.type !== "angelcloud-github-connected" || event.data?.namespace !== nsId) return;
      setWaiting(false);
      popup.current = null;
      void qc.invalidateQueries({ queryKey: ["github-connections", nsId] });
      void qc.invalidateQueries({ queryKey: ["github-repositories", nsId] });
      toast.success("GitHub connected");
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [nsId, qc]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      if (popup.current?.closed) setWaiting(false);
    }, 500);
    return () => window.clearInterval(timer);
  }, [waiting]);
  const startConnect = () => {
    if (!nsId || connect.isPending) return;
    popup.current = window.open("about:blank", "angelcloud-github", "width=640,height=760");
    if (!popup.current) {
      toast.error("Allow pop-ups for this site to connect GitHub.");
      return;
    }
    setWaiting(true);
    connect.mutate();
  };
  const installUrl = connections.data?.install_url;

  if (!nsId || connections.isPending) return <Skeleton className="h-28" />;
  if (connections.isError) {
    return <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">GitHub connections couldn’t be loaded.<Button type="button" variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button></div>;
  }
  if (!connections.data?.available) {
    return <p className="border border-dashed p-4 text-sm text-muted-foreground">GitHub isn’t configured on this platform yet. Use the Git source instead.</p>;
  }
  if (live.length === 0) {
    return <div className="flex flex-col items-start gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium">Connect GitHub</p>
        <p className="mt-1 text-sm text-muted-foreground">Choose repositories from your GitHub account or organization. Credentials stay with the namespace.</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="outline" size="sm" asChild><a href={`/app/ns/${encodeURIComponent(ns)}/settings/integrations`} target="_blank" rel="noreferrer">Manage integrations<ExternalLink /></a></Button>
        <Button type="button" size="sm" disabled={waiting || connect.isPending} onClick={startConnect}>
          {waiting || connect.isPending ? <Loader2 className="animate-spin" /> : <GitBranch />}
          {waiting ? "Waiting for GitHub" : "Connect GitHub"}
        </Button>
      </div>
    </div>;
  }
  if (selection) {
    return <div className="flex flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border bg-muted/20 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <GitBranch className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-mono text-sm">{selection.fullName}</span>
          <span className="shrink-0 text-xs text-muted-foreground">default {selection.defaultBranch}</span>
        </div>
        <div className="flex items-center gap-2">
          {installUrl && <Button type="button" variant="ghost" size="sm" asChild><a href={installUrl} target="_blank" rel="noreferrer">Manage access<ExternalLink /></a></Button>}
          <Button type="button" variant="outline" size="sm" onClick={() => { onSelection(null); onRefChange(""); }}>Change</Button>
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="github-ref">Branch or tag</Label>
        <Input
          id="github-ref"
          className={cn("font-mono", large && "h-11")}
          list="github-refs"
          value={ref}
          placeholder={`Default branch (${selection.defaultBranch})`}
          onChange={(e) => onRefChange(e.target.value)}
          spellCheck={false}
        />
        <datalist id="github-refs">
          {(refs.data?.branches ?? []).map((name) => <option key={`b-${name}`} value={name} />)}
          {(refs.data?.tags ?? []).map((name) => <option key={`t-${name}`} value={name} />)}
        </datalist>
        <p className="text-xs text-muted-foreground">Leave empty to follow the repository’s default branch. {refs.isPending ? "Loading branches…" : ""}</p>
      </div>
    </div>;
  }
  if (repositories.isPending) return <Skeleton className="h-40" />;
  if (repositories.isError) {
    return <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">Repositories couldn’t be loaded.<Button type="button" variant="outline" size="sm" onClick={() => void repositories.refetch()}>Retry</Button></div>;
  }
  const installations = repositories.data?.installations ?? [];
  if (installations.every((i) => i.repositories.length === 0)) {
    return <div className="flex flex-col items-start gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-sm font-medium">The GitHub App isn’t installed</p><p className="mt-1 text-sm text-muted-foreground">Install it on your account or organization, then choose the repositories it can read.</p></div>
      {installUrl && <Button type="button" size="sm" asChild><a href={installUrl} target="_blank" rel="noreferrer">Install GitHub App<ExternalLink /></a></Button>}
    </div>;
  }
  const needle = search.trim().toLowerCase();
  return <div className="flex flex-col gap-3">
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input className="pl-9" placeholder="Search repositories" value={search} onChange={(e) => setSearch(e.target.value)} spellCheck={false} />
    </div>
    <div className="flex max-h-72 flex-col gap-3 overflow-y-auto border">
      {installations.map((installation) => {
        const rows = installation.repositories.filter((repo) => !needle || repo.full_name.toLowerCase().includes(needle));
        if (rows.length === 0) return null;
        return <div key={installation.id} className="min-w-0">
          <div className="flex items-center gap-2 border-b bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            {installation.avatar_url ? <img src={installation.avatar_url} alt="" className="size-4" /> : <GitBranch className="size-3.5" />}
            <span className="truncate font-medium text-foreground">{installation.account_login}</span>
            <span className="ml-auto shrink-0">{rows.length} {rows.length === 1 ? "repository" : "repositories"}</span>
          </div>
          <div className="divide-y">
            {rows.map((repo) => <button key={repo.id} type="button" onClick={() => { onSelection({ installation: installation.id, repoId: repo.id, fullName: repo.full_name, defaultBranch: repo.default_branch }); onRefChange(""); }} className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40">
              <GitBranch className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono">{repo.full_name}</span>
              {repo.private && <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label="Private" />}
              <span className="shrink-0 text-xs text-muted-foreground">{repo.default_branch}</span>
            </button>)}
          </div>
        </div>;
      })}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>Showing repositories the connected people can read.</span>
      <div className="flex items-center gap-3">
        <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => void repositories.refetch()}><RefreshCw className="size-3.5" />Refresh</button>
        {installUrl && <a className="inline-flex items-center gap-1 hover:text-foreground" href={installUrl} target="_blank" rel="noreferrer">Install App<ExternalLink className="size-3" /></a>}
      </div>
    </div>
    {installations.some((i) => i.truncated) && <p className="text-xs text-warning">More than 1,000 repositories are available in one installation. Use GitHub to narrow the App’s access.</p>}
  </div>;
}
