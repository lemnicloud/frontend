import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ChevronDown, ExternalLink, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { SectionLabel } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { CopyButton } from "@/pages/Secrets";
import { mcpURL } from "@/lib/mcp";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const path = "/api/account/connected-apps";
const levels: Record<string, string> = { read: "Read", write: "Read + Write", delete: "Read + Write + Delete" };
const resources: Record<string, string> = { api: "API", mcp: "MCP" };

type Session = { id: string; created: string; last_used_at: string };
type Connection = {
  id: string;
  name: string;
  disabled: boolean;
  resources: string[];
  scopes: string[];
  level?: string;
  all_namespaces?: boolean;
  namespaces?: string[];
  sessions: Session[] | null;
};

function access(app: Connection) {
  if (!app.level) return "Sign in with angelbase";
  const reach = app.all_namespaces ? "All namespaces" : app.namespaces?.length ? app.namespaces.join(", ") : "No namespaces";
  return [app.resources.map((resource) => resources[resource] ?? resource).join(", "), reach].filter(Boolean).join(" · ");
}

function lastUsed(app: Connection) {
  const latest = (app.sessions ?? []).map((session) => session.last_used_at).sort().at(-1);
  return latest ? `Used ${timeAgo(latest)}` : "Never used";
}

/** How to connect an AI client: the MCP address to paste, with a copy button and the guide. */
function ConnectAIClient() {
  const url = mcpURL();
  return (
    <div className="flex min-w-0 flex-col gap-3 border bg-card p-4">
      <div className="flex min-w-0 items-start gap-3">
        <IconTile icon={Bot} />
        <div className="min-w-0">
          <h3 className="text-sm font-medium">Connect an AI client</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Paste this MCP address into ChatGPT, Claude, Cursor, Gemini, Grok, or any local MCP client, then sign in and choose the namespaces and access it gets.</p>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-2 border bg-muted/30 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs select-all" title={url}>{url}</code>
        <CopyButton value={url} label="Copy" />
      </div>
      <a href="/docs/mcp/" target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        MCP setup guide <ExternalLink className="size-3" aria-hidden="true" />
      </a>
    </div>
  );
}

/** Apps and agents the user approved, with their sessions. Each can be revoked. */
export function ConnectedApps() {
  const qc = useQueryClient();
  const queryKey = ["connected-apps"];
  const connections = useQuery({
    queryKey,
    queryFn: ({ signal }) => pb.send<Connection[]>(path, { signal }),
  });
  const [open, setOpen] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Connection | null>(null);
  const revoke = useMutation({
    mutationFn: (target: string) => pb.send(path + "/" + target, { method: "DELETE" }),
    onSuccess: (_, target) => {
      void qc.invalidateQueries({ queryKey });
      if (target.includes("/sessions/")) toast.success("Session ended");
      else {
        setRevoking(null);
        toast.success("App disconnected");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = connections.data ?? [];

  return (
    <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <SectionLabel as="h2">Connected apps</SectionLabel>
        <p className="mt-1 text-sm text-muted-foreground">Apps and agents you've allowed to use your account or namespaces.</p>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <ConnectAIClient />
        <p className="text-sm text-muted-foreground">{rows.length ? `${rows.length} ${rows.length === 1 ? "app" : "apps"}` : "Apps you connect appear here."}</p>
        <div className="border bg-card">
          {connections.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm">Connected apps couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button></div>
          ) : connections.isPending ? (
            <p className="px-4 py-5 text-sm text-muted-foreground">Loading connected apps…</p>
          ) : rows.length === 0 ? (
            <p className="px-4 py-5 text-sm text-muted-foreground">No connected apps yet. When you connect an app or agent to angelbase, you can review and revoke it here.</p>
          ) : (
            <ul className="divide-y">
              {rows.map((app) => {
                const sessions = app.sessions ?? [];
                const expanded = open === app.id;
                return (
                  <li key={app.id} className="text-sm">
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8rem_auto]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium" title={app.name}>{app.name}</span>
                        {app.level && <span className="shrink-0 border px-1.5 py-0.5 text-xs text-muted-foreground">{levels[app.level] ?? app.level}</span>}
                        {app.disabled && <span className="shrink-0 border px-1.5 py-0.5 text-xs text-muted-foreground">Paused</span>}
                      </span>
                      <span className="col-span-2 row-start-2 flex min-w-0 flex-col sm:col-span-1 sm:row-start-auto">
                        <span className="truncate text-xs text-muted-foreground" title={access(app)}>{access(app)}</span>
                        {sessions.length > 0 && (
                          <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : app.id)}
                            className="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                            {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
                            <ChevronDown aria-hidden="true" className={"size-3 transition-transform" + (expanded ? " rotate-180" : "")} />
                          </button>
                        )}
                      </span>
                      <span className="hidden text-xs text-muted-foreground sm:block">{lastUsed(app)}</span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8 justify-self-end" aria-label={`Actions for ${app.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem variant="destructive" onSelect={() => setRevoking(app)}><Trash2 />Revoke</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    {expanded && (
                      <ul className="divide-y border-t bg-muted/30">
                        {sessions.map((session) => (
                          <li key={session.id} className="flex items-center justify-between gap-3 px-4 py-2 pl-8">
                            <span className="min-w-0 text-xs text-muted-foreground">Connected {timeAgo(session.created)} · Used {timeAgo(session.last_used_at)}</span>
                            <Button variant="ghost" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(app.id + "/sessions/" + session.id)}>End session</Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={!!revoking} onOpenChange={(value) => { if (!value && !revoke.isPending) setRevoking(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke {revoking?.name}?</DialogTitle>
            <DialogDescription>
              {revoking?.level
                ? "Every session of this app loses access right away. Webhooks and schedules it created stop running. You can connect it again later."
                : "The app can no longer sign you in without asking again. You can connect it again later."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={revoke.isPending} onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>{revoke.isPending && <Loader2 className="animate-spin" />}Revoke app</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
