import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, KeyRound, Loader2, MoreHorizontal, Pencil, Plus, ShieldAlert, SquarePen, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Namespace } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { useAccount } from "@/components/mark";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/pages/Secrets";

type Level = "read" | "write" | "delete";

interface APIKey {
  id: string;
  name: string;
  /** Set on a namespace's key. */
  namespace?: string;
  /** Set on a user's key: every namespace the user belongs to, or the chosen ones. */
  all_namespaces?: boolean;
  namespaces?: string[];
  level: Level;
  preview?: string;
  created: string;
  last_used_at?: string;
}

/** Whose keys a list shows: one namespace's, or the signed-in user's. */
type KeyScope = { kind: "namespace"; nsId: string } | { kind: "account" };

function keysPath(scope: KeyScope) {
  return scope.kind === "namespace" ? `/api/namespaces/${scope.nsId}/api-keys` : "/api/account/api-keys";
}

const levels: { value: Level; label: string; detail: string; icon: typeof Eye }[] = [
  { value: "read", label: "Read", detail: "View services, deployments, usage, and activity.", icon: Eye },
  { value: "write", label: "Read + Write", detail: "Also create and change resources, and deploy.", icon: SquarePen },
  { value: "delete", label: "Read + Write + Delete", detail: "Also delete resources.", icon: ShieldAlert },
];

function levelLabel(level: Level) {
  return levels.find((l) => l.value === level)?.label ?? level;
}

/** The namespaces the signed-in user is a member of, which a user key can reach. */
function useMemberNamespaces() {
  const user = useAccount();
  const namespaces = useQuery({
    queryKey: ["namespaces"],
    queryFn: () => pb.collection("namespaces").getFullList<Namespace>({ sort: "kind,slug" }),
  });
  return { ...namespaces, data: namespaces.data?.filter((ns) => !!user && ns.readers?.includes(user.id)) };
}

/** A namespace's API keys, for scripts and CI. Owners and admins manage them. */
export function NamespaceAPIKeys({ nsId, canManage }: { nsId: string; canManage: boolean }) {
  return (
    <section id="secrets-api-keys" className="flex min-w-0 scroll-mt-20 flex-col gap-3">
      <APIKeyList scope={{ kind: "namespace", nsId }} enabled={canManage}
        header={(count, add) => (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <IconTile icon={KeyRound} />
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-base font-medium">API keys{count !== undefined && <span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{count}</span>}</h2>
                <p className="mt-0.5 text-sm text-muted-foreground">Access to this namespace for scripts, CI, the CLI, and <a href="/docs/mcp/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">MCP clients</a>.</p>
              </div>
            </div>
            {canManage && <Button variant="outline" size="sm" onClick={add}><Plus /> Add</Button>}
          </div>
        )}
        locked={<p className="px-4 py-5 text-sm text-muted-foreground">Only owners and admins can see and manage API keys.</p>}
        empty="No API keys yet. Add one for each script or pipeline, so one can be revoked without disturbing the others." />
    </section>
  );
}

/** The signed-in user's API keys, which reach several of their namespaces. */
export function AccountAPIKeys({ canCreate }: { canCreate: boolean }) {
  return (
    <APIKeyList scope={{ kind: "account" }} enabled canCreate={canCreate}
      header={(count, add) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{count ? `${count} ${count === 1 ? "key" : "keys"}` : "Keys for your own scripts and the CLI."}</p>
          {canCreate && <Button variant="outline" size="sm" onClick={add}><Plus /> Add</Button>}
        </div>
      )}
      empty={canCreate ? "No API keys yet. Add one for each computer or tool, so one can be revoked without disturbing the others." : "You can add API keys after you confirm your email."} />
  );
}

function APIKeyList({ scope, enabled, canCreate = true, header, locked, empty }: {
  scope: KeyScope;
  enabled: boolean;
  canCreate?: boolean;
  header: (count: number | undefined, add: () => void) => ReactNode;
  locked?: ReactNode;
  empty: string;
}) {
  const qc = useQueryClient();
  const path = keysPath(scope);
  const queryKey = ["api-keys", scope.kind === "namespace" ? scope.nsId : "account"];
  const keys = useQuery({
    queryKey,
    enabled,
    queryFn: ({ signal }) => pb.send<APIKey[]>(path, { signal }),
  });
  const namespaces = useMemberNamespaces();
  const [composing, setComposing] = useState<{ editing?: APIKey } | null>(null);
  const [token, setToken] = useState<{ name: string; token: string } | null>(null);
  const [revoking, setRevoking] = useState<APIKey | null>(null);
  const revoke = useMutation({
    mutationFn: (id: string) => pb.send(`${path}/${id}`, { method: "DELETE" }),
    onSuccess: () => { setRevoking(null); void qc.invalidateQueries({ queryKey }); toast.success("API key revoked"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = keys.data ?? [];
  const slugs = new Map((namespaces.data ?? []).map((ns) => [ns.id, ns.slug]));
  const reach = (key: APIKey) => {
    if (key.all_namespaces) return "All namespaces";
    const names = (key.namespaces ?? []).map((id) => slugs.get(id)).filter(Boolean);
    return names.length ? names.join(", ") : "No namespaces";
  };

  return (
    <>
      {header(enabled && keys.data ? rows.length : undefined, () => setComposing({}))}
      <div className="border bg-card">
        {!enabled ? locked : keys.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm">API keys couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void keys.refetch()}>Retry</Button></div>
        ) : keys.isPending ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">Loading API keys…</p>
        ) : rows.length === 0 ? (
          <p className="px-4 py-5 text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((key) => (
              <li key={key.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8rem_auto]">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium" title={key.name}>{key.name}</span>
                  <span className="shrink-0 border px-1.5 py-0.5 text-xs text-muted-foreground">{levelLabel(key.level)}</span>
                </span>
                <span className="col-span-2 row-start-2 flex min-w-0 flex-col sm:col-span-1 sm:row-start-auto">
                  <code className="truncate font-mono text-xs text-muted-foreground" title={`Key ID ${key.id}`}>{key.preview ?? key.id}</code>
                  {scope.kind === "account" && <span className="truncate text-xs text-muted-foreground" title={reach(key)}>{reach(key)}</span>}
                </span>
                <span className="hidden text-xs text-muted-foreground sm:block">{key.last_used_at ? `Used ${timeAgo(key.last_used_at)}` : "Never used"}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8 justify-self-end" aria-label={`Actions for ${key.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canCreate && <DropdownMenuItem onSelect={() => setComposing({ editing: key })}><Pencil />Edit</DropdownMenuItem>}
                    {canCreate && <DropdownMenuSeparator />}
                    <DropdownMenuItem variant="destructive" onSelect={() => setRevoking(key)}><Trash2 />Revoke</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </div>

      {composing && (
        <APIKeyComposer scope={scope} namespaces={namespaces.data} editing={composing.editing} onClose={() => setComposing(null)}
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
            <DialogDescription>
              {scope.kind === "namespace"
                ? <>Store it as a secret in your CI, or as <code className="font-mono text-foreground">ANGELBASE_API_KEY</code> for the CLI.</>
                : <>Set it as <code className="font-mono text-foreground">ANGELBASE_API_KEY</code> for the CLI. Choose a namespace with <code className="font-mono text-foreground">--namespace</code> or <code className="font-mono text-foreground">ANGELBASE_NAMESPACE</code>.</>}
            </DialogDescription>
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
    </>
  );
}

function APIKeyComposer({ scope, namespaces, editing, onClose, onDone }: {
  scope: KeyScope;
  namespaces?: Namespace[];
  editing?: APIKey;
  onClose: () => void;
  onDone: (key: APIKey & { token?: string }) => void;
}) {
  const account = scope.kind === "account";
  const [name, setName] = useState(editing?.name ?? "");
  const [level, setLevel] = useState<Level>(editing?.level ?? "read");
  const [all, setAll] = useState(editing ? !!editing.all_namespaces : true);
  const [picked, setChosen] = useState<string[]>(editing?.namespaces ?? []);
  // Namespaces the user has left drop out of the key when it is saved.
  const chosen = namespaces ? picked.filter((id) => namespaces.some((ns) => ns.id === id)) : picked;
  const path = keysPath(scope);
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { name: name.trim(), level };
      if (account) Object.assign(body, all ? { all_namespaces: true } : { all_namespaces: false, namespaces: chosen });
      return editing
        ? pb.send<APIKey>(`${path}/${editing.id}`, { method: "PATCH", body })
        : pb.send<APIKey & { token: string }>(path, { method: "POST", body });
    },
    onSuccess: onDone,
    onError: (e: Error) => toast.error(e.message),
  });
  const ready = !!name.trim() && (!account || all || chosen.length > 0) && !save.isPending;
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${editing.name}` : "New API key"}</DialogTitle>
          <DialogDescription>
            {editing ? "Changes apply to the next request made with this key."
              : account ? "The key can do no more than your role allows in each namespace." : "Choose the narrowest access the job needs."}
          </DialogDescription>
        </DialogHeader>
        <form id="api-key-form" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (ready) save.mutate(); }}>
          <div className="grid gap-1.5">
            <Label htmlFor="api-key-name">Name</Label>
            <Input id="api-key-name" autoFocus value={name} maxLength={64} autoComplete="off" placeholder={account ? "Work laptop" : "GitHub Actions deploy"} onChange={(e) => setName(e.target.value)} />
          </div>
          {account && (
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-sm font-medium">Namespaces</legend>
              {[{ value: true, label: "All namespaces", detail: "Every namespace you belong to, including ones you join later." },
                { value: false, label: "Only selected namespaces", detail: "Choose the namespaces this key can use." }].map(({ value, label, detail }) => (
                <label key={label} className="flex cursor-pointer items-start gap-3 border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
                  <input type="radio" name="api-key-reach" checked={all === value} onChange={() => setAll(value)} className="mt-0.5 shrink-0 accent-primary" />
                  <span className="min-w-0">
                    <span className="block font-medium">{label}</span>
                    <span className="block text-xs text-muted-foreground">{detail}</span>
                  </span>
                </label>
              ))}
              {!all && (
                <div className="max-h-48 overflow-y-auto border">
                  {namespaces === undefined ? (
                    <p className="px-3 py-2 text-sm text-muted-foreground">Loading namespaces…</p>
                  ) : namespaces.map((ns) => (
                    <Label key={ns.id} className="flex cursor-pointer items-center gap-2 border-b px-3 py-2 font-normal last:border-b-0">
                      <Checkbox checked={chosen.includes(ns.id)}
                        onCheckedChange={(value) => setChosen((ids) => value === true ? [...ids, ns.id] : ids.filter((id) => id !== ns.id))} />
                      <span className="truncate font-mono text-xs">{ns.slug}</span>
                      {ns.kind === "personal" && <span className="text-xs text-muted-foreground">Personal</span>}
                    </Label>
                  ))}
                </div>
              )}
            </fieldset>
          )}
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
