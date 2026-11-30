import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, KeyRound, Loader2, MoreHorizontal, Pencil, Plus, ShieldAlert, SquarePen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/pages/Secrets";

type Level = "read" | "write" | "delete";

interface APIKey {
  id: string;
  name: string;
  namespace: string;
  level: Level;
  preview?: string;
  created: string;
  last_used_at?: string;
}

const levels: { value: Level; label: string; detail: string; icon: typeof Eye }[] = [
  { value: "read", label: "Read", detail: "View services, deployments, usage, and activity.", icon: Eye },
  { value: "write", label: "Read + Write", detail: "Also create and change resources, and deploy.", icon: SquarePen },
  { value: "delete", label: "Read + Write + Delete", detail: "Also delete resources.", icon: ShieldAlert },
];

function levelLabel(level: Level) {
  return levels.find((l) => l.value === level)?.label ?? level;
}

/** A namespace's API keys, for scripts and CI. Owners and admins manage them. */
export function NamespaceAPIKeys({ nsId, canManage }: { nsId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const queryKey = ["api-keys", nsId];
  const keys = useQuery({
    queryKey,
    enabled: canManage,
    queryFn: ({ signal }) => pb.send<APIKey[]>(`/api/namespaces/${nsId}/api-keys`, { signal }),
  });
  const [composing, setComposing] = useState<{ editing?: APIKey } | null>(null);
  const [token, setToken] = useState<{ name: string; token: string } | null>(null);
  const [revoking, setRevoking] = useState<APIKey | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${nsId}/api-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => { setRevoking(null); void qc.invalidateQueries({ queryKey }); toast.success("API key revoked"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = keys.data ?? [];

  return (
    <section id="secrets-api-keys" className="flex min-w-0 scroll-mt-20 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={KeyRound} />
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-medium">API keys{canManage && keys.data && <span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{rows.length}</span>}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Access to this namespace for scripts, CI, and the CLI.</p>
          </div>
        </div>
        {canManage && <Button variant="outline" size="sm" onClick={() => setComposing({})}><Plus /> Add</Button>}
      </div>
      <div className="border bg-card">
        {!canManage ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">Only owners and admins can see and manage API keys.</p>
        ) : keys.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm">API keys couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void keys.refetch()}>Retry</Button></div>
        ) : keys.isPending ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">Loading API keys…</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">No API keys yet. Add one for each script or pipeline, so one can be revoked without disturbing the others.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((key) => (
              <li key={key.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8rem_auto]">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium" title={key.name}>{key.name}</span>
                  <span className="shrink-0 border px-1.5 py-0.5 text-xs text-muted-foreground">{levelLabel(key.level)}</span>
                </span>
                <code className="col-span-2 row-start-2 truncate font-mono text-xs text-muted-foreground sm:col-span-1 sm:row-start-auto" title={`Key ID ${key.id}`}>{key.preview ?? key.id}</code>
                <span className="hidden text-xs text-muted-foreground sm:block">{key.last_used_at ? `Used ${timeAgo(key.last_used_at)}` : "Never used"}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8 justify-self-end" aria-label={`Actions for ${key.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setComposing({ editing: key })}><Pencil />Edit</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setRevoking(key)}><Trash2 />Revoke</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </div>

      {composing && (
        <APIKeyComposer nsId={nsId} editing={composing.editing} onClose={() => setComposing(null)}
          onDone={(created) => {
            setComposing(null);
            void qc.invalidateQueries({ queryKey });
            if (created.token) setToken({ name: created.name, token: created.token });
            else toast.success("API key saved");
          }} />
      )}
      <Dialog open={!!token} onOpenChange={(open) => { if (!open) setToken(null); }}>
        <DialogContent className="sm:max-w-xl" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{token?.name} is ready</DialogTitle>
            <DialogDescription>Store it as a secret in your CI, or as <code className="font-mono text-foreground">ANGELBASE_API_KEY</code> for the CLI.</DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 border border-warning/50 bg-warning/10 p-3 text-xs">
            <ShieldAlert className="mt-px size-4 shrink-0 text-warning" />
            <span>Copy the key now. It won't be shown again, and if it's lost you'll need a new one.</span>
          </div>
          <div className="min-w-0 border bg-muted/30">
            <div className="flex items-center justify-between border-b py-1 pr-1 pl-3 text-xs text-muted-foreground">API key<CopyButton value={token?.token ?? ""} label="Copy" /></div>
            <pre className="overflow-x-auto p-3 font-mono text-xs leading-6 whitespace-pre-wrap break-all">{token?.token}</pre>
          </div>
          <DialogFooter><Button onClick={() => setToken(null)}>I've saved it</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!revoking} onOpenChange={(open) => { if (!open && !revoke.isPending) setRevoking(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke {revoking?.name}?</DialogTitle>
            <DialogDescription>Anything using this key loses access right away. Webhooks and schedules it created stop running. This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={revoke.isPending} onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>{revoke.isPending && <Loader2 className="animate-spin" />}Revoke key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function APIKeyComposer({ nsId, editing, onClose, onDone }: { nsId: string; editing?: APIKey; onClose: () => void; onDone: (key: APIKey & { token?: string }) => void }) {
  const [name, setName] = useState(editing?.name ?? "");
  const [level, setLevel] = useState<Level>(editing?.level ?? "read");
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), level };
      return editing
        ? pb.send<APIKey>(`/api/namespaces/${nsId}/api-keys/${editing.id}`, { method: "PATCH", body })
        : pb.send<APIKey & { token: string }>(`/api/namespaces/${nsId}/api-keys`, { method: "POST", body });
    },
    onSuccess: onDone,
    onError: (e: Error) => toast.error(e.message),
  });
  const ready = !!name.trim() && !save.isPending;
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${editing.name}` : "New API key"}</DialogTitle>
          <DialogDescription>{editing ? "Changes apply to the next request made with this key." : "Choose the narrowest access the job needs."}</DialogDescription>
        </DialogHeader>
        <form id="api-key-form" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (ready) save.mutate(); }}>
          <div className="grid gap-1.5">
            <Label htmlFor="api-key-name">Name</Label>
            <Input id="api-key-name" autoFocus value={name} maxLength={64} autoComplete="off" placeholder="GitHub Actions deploy" onChange={(e) => setName(e.target.value)} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">Access</legend>
            {levels.map(({ value, label, detail, icon: Icon }) => (
              <label key={value} className="flex cursor-pointer items-start gap-3 border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
                <input type="radio" name="api-key-level" value={value} checked={level === value} onChange={() => setLevel(value)} className="mt-0.5 shrink-0 accent-primary" />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-medium"><Icon aria-hidden="true" className="size-3.5" />{label}</span>
                  <span className="block text-xs text-muted-foreground">{detail}</span>
                </span>
              </label>
            ))}
            <p className="text-xs text-muted-foreground">No key can open a shell, browse volume files, or manage API keys.</p>
          </fieldset>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="api-key-form" disabled={!ready}>{save.isPending && <Loader2 className="animate-spin" />}{editing ? "Save" : "Create key"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
