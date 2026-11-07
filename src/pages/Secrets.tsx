import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Cloud, Copy, Eye, EyeOff, Fingerprint, GitBranch, KeyRound, Loader2, MoreHorizontal, Plus, RefreshCw, ShieldAlert, Sparkles, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type MemberInfo, type Secret, type SecretKind } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { usePlatformInfo } from "@/components/service-controls";
import { CopyText } from "@/components/service-domains";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const kinds: Record<SecretKind, { label: string; icon: LucideIcon; blurb: string; tone: string }> = {
  git_https: { label: "Git over HTTPS", icon: GitBranch, blurb: "A username and a password or access token, for private repositories.", tone: "bg-primary/10 text-primary" },
  git_ssh: { label: "Git over SSH", icon: Terminal, blurb: "A key pair. Generate one here, or bring your own.", tone: "bg-brand-turquoise/15 text-brand-turquoise" },
  s3: { label: "S3", icon: Cloud, blurb: "An access key for apps and tools to reach your volumes.", tone: "bg-muted text-foreground" },
};
const kindOrder: SecretKind[] = ["git_https", "git_ssh", "s3"];

/** Whether S3 is offered, and whether this user can change a namespace's secrets: writers can. */
export function useS3Credentials(nsId?: string) {
  const info = usePlatformInfo();
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  return { domain: info.data?.storage_domain ?? "", canManage: !!role && role !== "viewer" };
}

type Created = Secret & { secret?: string };

export function SecretsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/secrets" });
  const { kind: filter } = useSearch({ from: "/shell/ns/$ns/secrets" });
  const navigate = useNavigate();
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const { domain, canManage } = useS3Credentials(nsId);
  const qc = useQueryClient();
  const key = ["secrets", nsId];
  const secrets = useQuery({ queryKey: key, enabled: !!nsId, queryFn: () => pb.send<Secret[]>(`/api/namespaces/${nsId}/secrets`, {}) });
  const [composing, setComposing] = useState<{ kind?: SecretKind; editing?: Secret } | null>(null);
  const [revealed, setRevealed] = useState<Created | null>(null);
  const [deleting, setDeleting] = useState<Secret | null>(null);
  const available = kindOrder.filter((k) => k !== "s3" || domain);
  const list = (secrets.data ?? []).filter((s) => !filter || s.kind === filter);
  const count = (k: SecretKind) => (secrets.data ?? []).filter((s) => s.kind === k).length;
  const endpoint = namespace.data ? `https://${namespace.data.slug}.${domain}` : "";
  const remove = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${nsId}/secrets/${id}`, { method: "DELETE" }),
    onSuccess: () => { setDeleting(null); void qc.invalidateQueries({ queryKey: key }); toast.success("Secret deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium">Secrets</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Credentials the platform uses for you: your private Git repositories, and S3 access to your volumes. Values are encrypted and can't be read back.</p>
        </div>
        {canManage && <Button onClick={() => setComposing({ kind: filter })}><Plus /> New secret</Button>}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Kind">
        {[undefined, ...available].map((k) => {
          const active = filter === k;
          const total = k ? count(k) : secrets.data?.length ?? 0;
          return (
            <button key={k ?? "all"} type="button" role="tab" aria-selected={active} onClick={() => void navigate({ to: "/ns/$ns/secrets", params: { ns }, search: k ? { kind: k } : {} })}
              className={cn("inline-flex h-8 items-center gap-2 border px-3 text-sm transition-colors", active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>
              {k ? kinds[k].label : "All"}<span className={cn("font-mono text-xs", active ? "opacity-80" : "text-muted-foreground")}>{total}</span>
            </button>
          );
        })}
      </div>

      {(filter === "s3" || (!filter && count("s3") > 0)) && domain && namespace.data && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border bg-muted/20 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 text-muted-foreground"><Cloud className="size-4" />S3 endpoint</span>
          <span className="min-w-0 text-xs"><CopyText value={endpoint} label="S3 endpoint" /></span>
          <Link to="/ns/$ns/storage" params={{ ns }} className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Turn S3 on for a volume</Link>
        </div>
      )}

      {secrets.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Secrets couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void secrets.refetch()}>Retry</Button></div>
      ) : !secrets.data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><Skeleton className="h-44" /><Skeleton className="h-44" /><Skeleton className="h-44" /></div>
      ) : list.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(filter ? [filter] : available).map((k) => <StarterTile key={k} kind={k} disabled={!canManage} onClick={() => setComposing({ kind: k })} />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => <SecretCard key={s.id} secret={s} canManage={canManage} onReplace={() => setComposing({ kind: s.kind, editing: s })} onDelete={() => setDeleting(s)} />)}
          {canManage && <button type="button" onClick={() => setComposing({ kind: filter })} className="flex min-h-44 flex-col items-center justify-center gap-2 border border-dashed text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-foreground"><Plus className="size-5" />New secret</button>}
        </div>
      )}
      {!canManage && secrets.data && <p className="text-sm text-muted-foreground">Viewers can see secrets, but only members who edit services can change them.</p>}

      {composing && nsId && (
        <Composer nsId={nsId} kinds={available} initial={composing} onClose={() => setComposing(null)}
          onDone={(created) => { setComposing(null); void qc.invalidateQueries({ queryKey: key }); if (created.secret || (created.kind === "git_ssh" && created.public_key && !composing.editing)) setRevealed(created); else toast.success("Secret saved"); }} />
      )}
      <Reveal created={revealed} endpoint={endpoint} onDone={() => setRevealed(null)} />
      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>{deleting?.kind === "s3" ? "Anything using this key loses access right away." : "Anything using it can no longer reach your repository."} This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>{remove.isPending && <Loader2 className="animate-spin" />}Delete secret</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KindTile({ kind, className }: { kind: SecretKind; className?: string }) {
  const Icon = kinds[kind].icon;
  return <span className={cn("flex size-10 shrink-0 items-center justify-center", kinds[kind].tone, className)} aria-hidden="true"><Icon className="size-5" /></span>;
}

function StarterTile({ kind, disabled, onClick }: { kind: SecretKind; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="group flex min-h-44 flex-col items-start gap-4 border border-dashed p-5 text-left transition-colors enabled:hover:border-primary/50 enabled:hover:bg-primary/5 disabled:opacity-70">
      <KindTile kind={kind} />
      <span>
        <span className="block font-medium">{kinds[kind].label}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{kinds[kind].blurb}</span>
      </span>
      {!disabled && <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary"><Plus className="size-4" />Add one</span>}
    </button>
  );
}

function SecretCard({ secret, canManage, onReplace, onDelete }: { secret: Secret; canManage: boolean; onReplace: () => void; onDelete: () => void }) {
  return (
    <article className="flex min-h-44 min-w-0 flex-col border bg-card">
      <div className="flex items-start gap-3 p-5">
        <KindTile kind={secret.kind} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium" title={secret.name}>{secret.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{kinds[secret.kind].label}</p>
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="-mr-2 -mt-1 size-8 shrink-0" aria-label={`Actions for ${secret.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {secret.kind !== "s3" && <DropdownMenuItem onSelect={onReplace}><RefreshCw />Replace</DropdownMenuItem>}
              {secret.kind !== "s3" && <DropdownMenuSeparator />}
              <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <dl className="grid flex-1 content-start gap-3 border-t px-5 py-4 text-xs">
        {secret.kind === "git_https" && <Visible label="Username" value={secret.username || "None"} mono={!!secret.username} />}
        {secret.kind === "git_https" && <Visible label="Password" value="••••••••" />}
        {secret.kind === "git_ssh" && <Visible label="Fingerprint" icon={Fingerprint} value={secret.fingerprint} mono />}
        {secret.kind === "git_ssh" && secret.public_key && <div className="flex items-center justify-between gap-2"><dt className="text-muted-foreground">Public key</dt><dd><CopyButton value={secret.public_key} label="Copy" /></dd></div>}
        {secret.kind === "s3" && <div className="min-w-0"><dt className="text-muted-foreground">Access key</dt><dd className="mt-1"><CopyText value={secret.access_key_id} label={`access key of ${secret.name}`} /></dd></div>}
      </dl>
      <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">{secret.updated && secret.updated !== secret.created ? `Replaced ${timeAgo(secret.updated)}` : `Added ${timeAgo(secret.created)}`}</p>
    </article>
  );
}

function Visible({ label, value, mono, icon: Icon }: { label: string; value: string; mono?: boolean; icon?: LucideIcon }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-muted-foreground">{Icon && <Icon className="size-3.5" />}{label}</dt>
      <dd className={cn("mt-1 break-all", mono && "font-mono")}>{value}</dd>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { toast.error("Couldn't copy. Select the text instead."); }
    }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : label}</Button>
  );
}

/** Creating a secret, or replacing one's values. It starts from the kind, then asks only for what that kind needs. */
function Composer({ nsId, kinds: available, initial, onClose, onDone }: { nsId: string; kinds: SecretKind[]; initial: { kind?: SecretKind; editing?: Secret }; onClose: () => void; onDone: (created: Created) => void }) {
  const editing = initial.editing;
  const [kind, setKind] = useState<SecretKind | undefined>(initial.kind ?? (available.length === 1 ? available[0] : undefined));
  const [name, setName] = useState(editing?.name ?? "");
  const [username, setUsername] = useState(editing?.username ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sshMode, setSSHMode] = useState<"generate" | "paste">(editing ? "paste" : "generate");
  const [privateKey, setPrivateKey] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { name: name.trim() };
      if (kind === "git_https") {
        body.username = username;
        if (!editing || password) body.password = password;
      }
      if (kind === "git_ssh") {
        if (sshMode === "generate") body.generate = true;
        else if (privateKey.trim()) { body.private_key = privateKey; body.passphrase = passphrase; }
      }
      return editing
        ? pb.send<Created>(`/api/namespaces/${nsId}/secrets/${editing.id}`, { method: "PATCH", body })
        : pb.send<Created>(`/api/namespaces/${nsId}/secrets`, { method: "POST", body: { ...body, kind } });
    },
    onSuccess: onDone,
    onError: (e: Error) => toast.error(e.message),
  });
  const ready = !!kind && !!name.trim() && (kind !== "git_https" || !!editing || !!username.trim() || !!password) && (kind !== "git_ssh" || sshMode === "generate" || !!editing || !!privateKey.trim());
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{editing ? `Replace ${editing.name}` : kind ? `New ${kinds[kind].label} secret` : "New secret"}</SheetTitle>
          <SheetDescription>{editing ? "Leave a value empty to keep the one saved." : kind ? kinds[kind].blurb : "What will it unlock?"}</SheetDescription>
        </SheetHeader>
        {!kind ? (
          <div className="grid gap-3 overflow-y-auto p-4">
            {available.map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} className="flex items-center gap-4 border p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5">
                <KindTile kind={k} />
                <span className="min-w-0"><span className="block font-medium">{kinds[k].label}</span><span className="mt-0.5 block text-sm text-muted-foreground">{kinds[k].blurb}</span></span>
              </button>
            ))}
          </div>
        ) : (
          <form id="secret-form" className="grid flex-1 content-start gap-5 overflow-y-auto p-4" onSubmit={(e) => { e.preventDefault(); if (ready) save.mutate(); }}>
            <div className="flex items-center gap-3">
              <KindTile kind={kind} />
              <div className="grid flex-1 gap-1.5"><Label htmlFor="secret-name">Name</Label><Input id="secret-name" autoFocus value={name} maxLength={64} onChange={(e) => setName(e.target.value)} placeholder={kind === "s3" ? "Backup script" : kind === "git_ssh" ? "Deploy key" : "GitHub"} /></div>
            </div>
            {kind === "git_https" && (
              <>
                <div className="grid gap-1.5"><Label htmlFor="secret-username">Username <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="secret-username" className="font-mono" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} /></div>
                <div className="grid gap-1.5">
                  <Label htmlFor="secret-password">Password or access token <span className="font-normal text-muted-foreground">Optional</span></Label>
                  <div className="relative"><Input id="secret-password" className="pr-9 font-mono" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder={editing ? "•••••••• (unchanged)" : ""} />
                    <button type="button" className="absolute inset-y-0 right-2 text-muted-foreground hover:text-foreground" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>
                  <p className="text-xs text-muted-foreground">Most Git hosts want a personal access token here, not your account password.</p>
                </div>
              </>
            )}
            {kind === "git_ssh" && (
              <>
                <div role="radiogroup" aria-label="Key" className="grid grid-cols-2 border text-sm">
                  {([["generate", Sparkles, "Generate a key"], ["paste", KeyRound, "Use my own key"]] as const).map(([mode, Icon, label]) => (
                    <button key={mode} type="button" role="radio" aria-checked={sshMode === mode} onClick={() => setSSHMode(mode)} className={cn("flex h-10 items-center justify-center gap-2 font-medium transition-colors", sshMode === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}><Icon className="size-4" />{label}</button>
                  ))}
                </div>
                {sshMode === "generate" ? (
                  <div className="flex gap-3 border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                    <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p>{editing ? "A new key replaces the saved one. Add its public key to your repository, and remove the old one." : "You'll get a public key to add to your repository as a deploy key. The private key never leaves the platform."}</p>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-1.5"><Label htmlFor="secret-private-key">Private key</Label><Textarea id="secret-private-key" className="min-h-40 font-mono text-xs" value={privateKey} onChange={(e) => setPrivateKey(e.target.value)} placeholder={editing ? "Leave empty to keep the saved key" : "-----BEGIN OPENSSH PRIVATE KEY-----"} spellCheck={false} /></div>
                    <div className="grid gap-1.5"><Label htmlFor="secret-passphrase">Passphrase <span className="font-normal text-muted-foreground">Optional</span></Label><Input id="secret-passphrase" type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} autoComplete="new-password" /></div>
                  </>
                )}
              </>
            )}
            {kind === "s3" && (
              <div className="flex gap-3 border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>Create one key for each app or person, so one can be deleted without disturbing the others. Its secret is shown once.</p>
              </div>
            )}
          </form>
        )}
        <SheetFooter className="flex-row justify-end border-t">
          {kind && !editing && !initial.kind && <Button type="button" variant="ghost" className="mr-auto" onClick={() => setKind(undefined)}>Back</Button>}
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          {kind && <Button type="submit" form="secret-form" disabled={!ready || save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}{editing ? "Save" : kind === "git_ssh" && sshMode === "generate" ? "Generate key" : "Add secret"}</Button>}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** What can only be copied once: an S3 key's secret, or a generated key's public half to add to a repository. */
function Reveal({ created, endpoint, onDone }: { created: Created | null; endpoint: string; onDone: () => void }) {
  const s3 = created?.kind === "s3";
  const text = !created ? "" : s3 ? `AWS_ACCESS_KEY_ID=${created.access_key_id}\nAWS_SECRET_ACCESS_KEY=${created.secret}\nAWS_ENDPOINT_URL=${endpoint}\nAWS_REGION=auto` : created.public_key;
  return (
    <Dialog open={!!created} onOpenChange={(open) => { if (!open) onDone(); }}>
      <DialogContent className="sm:max-w-2xl" onInteractOutside={(e) => s3 && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{created?.name} is ready</DialogTitle>
          <DialogDescription>{s3 ? "Paste these into your app's environment variables." : "Add this public key to your repository, as a deploy key on GitHub or GitLab, or to your account."}</DialogDescription>
        </DialogHeader>
        {s3 && (
          <div className="flex items-start gap-2 border border-warning/50 bg-warning/10 p-3 text-xs">
            <ShieldAlert className="mt-px size-4 shrink-0 text-warning" />
            <span>Save the secret now. It won't be shown again, and if it's lost you'll need a new key.</span>
          </div>
        )}
        <div className="min-w-0 border bg-muted/30">
          <div className="flex items-center justify-between border-b py-1 pr-1 pl-3 text-xs text-muted-foreground">{s3 ? ".env" : "Public key"}<CopyButton value={text} label="Copy" /></div>
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-6 whitespace-pre-wrap break-all">{text}</pre>
        </div>
        {!s3 && created?.fingerprint && <p className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground"><Fingerprint className="size-3.5" />{created.fingerprint}</p>}
        <DialogFooter><Button onClick={onDone}>{s3 ? "I've saved it" : "Done"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
