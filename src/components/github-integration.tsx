import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, GitBranch, Loader2, Plus, Unplug } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb } from "@/lib/pb";
import { useGitHubConnections, type GitHubConnection } from "@/lib/github";
import { ActionHint } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

/** Settings → Integrations: the namespace's GitHub App authorizations. */
export function GitHubIntegration({ namespace, namespaceSlug, canManage }: { namespace: string; namespaceSlug: string; canManage: boolean }) {
  const qc = useQueryClient();
  const connections = useGitHubConnections(namespace);
  const [adding, setAdding] = useState(false);
  const disconnect = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${namespace}/github/connections/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["github-connections", namespace] });
      void qc.invalidateQueries({ queryKey: ["github-repositories", namespace] });
      toast.success("GitHub disconnected");
    },
  });
  const items = connections.data?.items ?? [];
  const available = !!connections.data?.available;
  const addHint = !canManage ? "Owners, admins, and developers can connect GitHub." : connections.data && !available ? "GitHub isn’t available on this platform yet." : undefined;
  const addButton = <Button type="button" size="sm" disabled={!canManage || !available} onClick={() => setAdding(true)}><Plus />Connect GitHub</Button>;
  return <section className="min-w-0 border bg-card" aria-labelledby="github-heading">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="pixel-corners inline-flex size-9 shrink-0 items-center justify-center bg-muted" aria-hidden><GitBranch className="size-4.5" /></span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="github-heading" className="text-sm font-medium">GitHub</h2>
            {connections.isSuccess && (items.length
              ? <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{items.length} {items.length === 1 ? "account" : "accounts"}</span>
              : <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{available ? "Not connected" : "Unavailable"}</span>)}
          </div>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">Create services from GitHub repositories. Installation tokens are minted by the platform and never shown.</p>
        </div>
      </div>
      {!!items.length && <ActionHint hint={addHint}>{addButton}</ActionHint>}
    </div>
    {connections.isPending ? <div className="p-4"><Skeleton className="h-12" /></div>
      : connections.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">GitHub connections couldn’t be loaded.<Button type="button" variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button></div>
      : items.length ? <ul className="divide-y">
        {items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
          {item.avatar_url ? <img src={item.avatar_url} alt="" className="size-7 shrink-0" /> : <GitBranch className="size-5 shrink-0 text-muted-foreground" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="break-all text-sm font-medium">{item.account_login}</span>{item.mine && <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">you</span>}</div>
            <p className="mt-0.5 text-xs text-muted-foreground">{item.live ? "Connected" : item.revoked ? "Reconnect needed" : "Not active"}</p>
          </div>
          {canManage && <Button type="button" variant="outline" size="sm" disabled={disconnect.isPending} onClick={() => disconnect.mutate(item.id)}><Unplug />Disconnect</Button>}
        </li>)}
      </ul>
      : <div className="flex flex-col items-start gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-medium">No GitHub account connected</p><p className="mt-1 max-w-md text-sm text-muted-foreground">Connect an account, then pick its repositories when creating a service.</p></div>
        <ActionHint hint={addHint} className="items-start sm:items-end">{addButton}</ActionHint>
      </div>}
    {available && <p className="flex flex-wrap items-center gap-2 border-t px-5 py-3 text-xs text-muted-foreground">
      Disconnecting doesn’t uninstall the App or stop existing services.
      {connections.data?.install_url && <a className="inline-flex items-center gap-1 hover:text-foreground" href={connections.data.install_url} target="_blank" rel="noreferrer">Manage installations<ExternalLink className="size-3" /></a>}
      <a className="inline-flex items-center gap-1 hover:text-foreground" href={`/app/ns/${encodeURIComponent(namespaceSlug)}/settings/integrations`} target="_blank" rel="noreferrer">Settings<ExternalLink className="size-3" /></a>
    </p>}
    <AddGitHubConnection namespace={namespace} open={adding} onOpenChange={setAdding} />
  </section>;
}

function AddGitHubConnection({ namespace, open, onOpenChange }: { namespace: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const [waiting, setWaiting] = useState(false);
  const popup = useRef<Window | null>(null);
  const connect = useMutation({
    mutationFn: () => pb.send<{ url: string }>(`/api/namespaces/${namespace}/github/connections`, { method: "POST" }),
    onSuccess: ({ url }) => { if (popup.current) popup.current.location.href = url; },
    onError: () => { popup.current?.close(); setWaiting(false); },
  });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup.current || event.data?.type !== "angelcloud-github-connected" || event.data?.namespace !== namespace) return;
      setWaiting(false);
      popup.current = null;
      void qc.invalidateQueries({ queryKey: ["github-connections", namespace] });
      void qc.invalidateQueries({ queryKey: ["github-repositories", namespace] });
      onOpenChange(false);
      toast.success("GitHub connected");
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [namespace, qc, onOpenChange]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => { if (popup.current?.closed) setWaiting(false); }, 500);
    return () => window.clearInterval(timer);
  }, [waiting]);
  function start() {
    popup.current = window.open("about:blank", "angelcloud-github", "width=640,height=760");
    if (!popup.current) { toast.error("Allow pop-ups for this site to connect GitHub."); return; }
    setWaiting(true);
    connect.mutate();
  }
  function change(next: boolean) {
    if (!next) { popup.current?.close(); setWaiting(false); connect.reset(); }
    onOpenChange(next);
  }
  return <Dialog open={open} onOpenChange={change}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><GitBranch className="size-4" />Connect GitHub</DialogTitle>
        <DialogDescription>GitHub opens in a new window to approve access. Install the App on an account or organization, then return here.</DialogDescription>
      </DialogHeader>
      {waiting ? <div role="status" className="flex items-center gap-3 border bg-muted/30 p-4 text-sm"><Loader2 className="size-4 animate-spin text-muted-foreground" /><div><p className="font-medium">Waiting for GitHub</p><p className="mt-0.5 text-xs text-muted-foreground">Finish signing in from the window that opened. This updates on its own.</p></div></div>
        : <p className="text-sm text-muted-foreground">The platform never sees your GitHub password. It stores an encrypted authorization for this namespace.</p>}
      {connect.isError && <p role="alert" className="text-sm text-destructive">{connect.error.message || "GitHub couldn’t be connected. Try again."}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => change(false)}>Cancel</Button>
        {waiting ? <Button type="button" variant="outline" onClick={() => popup.current?.focus()}>Show GitHub window</Button>
          : <Button type="button" onClick={start} disabled={connect.isPending}>Continue to GitHub<ExternalLink /></Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

/** The OAuth popup's landing page. It completes the flow and tells the opener. */
export function GitHubCallback() {
  const [parameters] = useState(() => new URLSearchParams(window.location.search));
  const [message, setMessage] = useState("Connecting GitHub…");
  const pending = useRef<Promise<{ namespace: string; connection: { id: string } }> | undefined>(undefined);
  useEffect(() => {
    const code = parameters.get("code"), state = parameters.get("state");
    window.history.replaceState(null, "", window.location.pathname);
    if (!currentUser() || !code || !state) {
      setMessage("Connection was not completed. Sign in to angelbase and connect GitHub again.");
      return;
    }
    pending.current ??= pb.send("/api/github/connections/complete", { method: "POST", body: { code, state } });
    void pending.current.then((result) => {
      setMessage("GitHub connected. You can close this window and refresh the repository list.");
      window.opener?.postMessage({ type: "angelcloud-github-connected", namespace: result.namespace, connection: result.connection.id }, window.location.origin);
      if (window.opener) window.close();
    }).catch(() => setMessage("GitHub could not be connected. Close this window and try again."));
  }, [parameters]);
  return <main className="mx-auto max-w-lg p-8"><h1 className="mb-4 text-xl font-semibold">GitHub</h1><p role="status">{message}</p></main>;
}
