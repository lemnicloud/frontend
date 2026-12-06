import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { useParams, useSearch } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Cloud, Copy, Eye, EyeOff, Fingerprint, GitBranch, KeyRound, Loader2, MoreHorizontal, Plus, RefreshCw, ShieldAlert, Sparkles, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, s3Endpoint, type MemberInfo, type Region, type Secret, type SecretKind } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { countryFlag, useRegions } from "@/components/service-controls";
import { CopyText } from "@/components/service-domains";
import { PageHeader } from "@/components/console";
import { IconTile } from "@/components/icon-tile";
import { NamespaceAPIKeys } from "@/components/api-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const kinds: Record<SecretKind, { label: string; icon: LucideIcon; blurb: string }> = {
  git_https: { label: "Git over HTTPS", icon: GitBranch, blurb: "A username and a password or access token, for private repositories." },
  git_ssh: { label: "Git over SSH", icon: Terminal, blurb: "A key pair. Generate one here, or bring your own." },
  s3: { label: "S3", icon: Cloud, blurb: "An access key for apps and tools to reach your volumes." },
};
const kindOrder: SecretKind[] = ["git_https", "git_ssh", "s3"];

/** The regions S3 is offered in, and whether this user can change a namespace's secrets: writers can. */
export function useS3Credentials(nsId?: string) {
  const regions = useRegions();
  const s3Regions = (regions.data ?? []).filter((r) => !!r.s3_domain);
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  return { s3Regions, canManage: !!role && role !== "viewer", canManageKeys: role === "owner" || role === "admin" };
}

type Created = Secret & { secret?: string };

export function SecretsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/secrets" });
  const { kind: focus } = useSearch({ from: "/shell/ns/$ns/secrets" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const { s3Regions, canManage, canManageKeys } = useS3Credentials(nsId);
  const qc = useQueryClient();
  const key = ["secrets", nsId];
  const secrets = useQuery({ queryKey: key, enabled: !!nsId, queryFn: () => pb.send<Secret[]>(`/api/namespaces/${nsId}/secrets`, {}) });
  const [composing, setComposing] = useState<{ kind?: SecretKind; editing?: Secret } | null>(null);
  const [revealed, setRevealed] = useState<Created | null>(null);
  const [deleting, setDeleting] = useState<Secret | null>(null);
  const available = kindOrder.filter((k) => k !== "s3" || s3Regions.length > 0);
  const endpoints = s3Endpoints(s3Regions, namespace.data?.slug);
  // A link like Storage's Manage credentials opens on its kind's group.
  useEffect(() => {
    if (focus && secrets.data) document.getElementById(`secrets-${focus}`)?.scrollIntoView({ block: "start" });
  }, [focus, secrets.data]);
  const remove = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${nsId}/secrets/${id}`, { method: "DELETE" }),
    onSuccess: () => { setDeleting(null); void qc.invalidateQueries({ queryKey: key }); toast.success("Secret deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex min-w-0 w-full flex-col gap-10 p-4 sm:p-6">
      <PageHeader title="Secrets" description="Credentials the platform uses for you. Values are encrypted and can't be read back." docs="secrets/" docsTopic="Secrets" />

      {namespace.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Namespace couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void namespace.refetch()}>Retry</Button></div>
      ) : secrets.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Secrets couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void secrets.refetch()}>Retry</Button></div>
      ) : !nsId || secrets.isPending ? (
        <div className="flex flex-col gap-10"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      ) : (
        available.map((k) => {
          const rows = secrets.data.filter((s) => s.kind === k);
          return (
            <section key={k} id={`secrets-${k}`} className="flex min-w-0 scroll-mt-20 flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <KindTile kind={k} />
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-base font-medium">{kinds[k].label}<span className="border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">{rows.length}</span></h2>
                    <p className="mt-0.5 text-sm text-muted-foreground">{kinds[k].blurb}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {k === "s3" && namespace.data && <S3Endpoints endpoints={endpoints} />}
                  {canManage && <Button variant="outline" size="sm" onClick={() => setComposing({ kind: k })}><Plus /> Add</Button>}
                </div>
              </div>
              <div className="border bg-card">
                {rows.length === 0 ? (
                  <p className="px-4 py-5 text-sm text-muted-foreground">{k === "s3" ? "No S3 keys yet. Add one for each app or person that needs access." : `No ${kinds[k].label} secrets yet.`}</p>
                ) : (
                  <ul className="divide-y">
                    {rows.map((s) => <SecretRow key={s.id} secret={s} canManage={canManage} onReplace={() => setComposing({ kind: s.kind, editing: s })} onDelete={() => setDeleting(s)} />)}
                  </ul>
                )}
              </div>
            </section>
          );
        })
      )}
      {nsId && secrets.data && <NamespaceAPIKeys nsId={nsId} canManage={canManageKeys} />}
      {!canManage && secrets.data && <p className="text-sm text-muted-foreground">Viewers can see secrets, but only members who edit services can change them.</p>}

      {composing && nsId && (
        <SecretComposer nsId={nsId} kinds={available} initial={composing} onClose={() => setComposing(null)}
          onDone={(created) => { setComposing(null); void qc.invalidateQueries({ queryKey: key }); if (created.secret || (created.kind === "git_ssh" && created.public_key && !composing.editing)) setRevealed(created); else toast.success("Secret saved"); }} />
      )}
      <SecretReveal created={revealed} endpoints={endpoints} onDone={() => setRevealed(null)} />
      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>{deleting?.kind === "s3" ? "Anything using this key loses access right away." : "Services using it can no longer reach their repository."} This can't be undone.</DialogDescription>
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

type S3RegionEndpoint = { region: Pick<Region, "name" | "display_name" | "country">; url: string };

/** A namespace's S3 endpoint in each region that offers S3, in region order. */
function s3Endpoints(regions: Region[], slug: string | undefined): S3RegionEndpoint[] {
  return regions.map((region) => ({ region, url: s3Endpoint(slug, region.s3_domain) })).filter((e) => e.url);
}

/** The S3 endpoints, one per region. With one region it's labeled Endpoint alone. */
function S3Endpoints({ endpoints }: { endpoints: S3RegionEndpoint[] }) {
  if (endpoints.length <= 1) return <span className="flex items-center gap-2 text-xs text-muted-foreground">Endpoint <CopyText value={endpoints[0]?.url ?? ""} label="S3 endpoint" /></span>;
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {endpoints.map((e) => (
        <div key={e.region.name} className="contents">
          <dt className="flex items-center gap-1.5">{countryFlag(e.region.country) && <span aria-hidden>{countryFlag(e.region.country)}</span>}{e.region.display_name || e.region.name}</dt>
          <dd className="min-w-0"><CopyText value={e.url} label={`${e.region.display_name || e.region.name} S3 endpoint`} /></dd>
        </div>
      ))}
    </dl>
  );
}

function KindTile({ kind, className }: { kind: SecretKind; className?: string }) {
  return <IconTile icon={kinds[kind].icon} className={className} />;
}

/** One secret: its name, what stays visible, when it was added, and its actions. */
function SecretRow({ secret, canManage, onReplace, onDelete }: { secret: Secret; canManage: boolean; onReplace: () => void; onDelete: () => void }) {
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_8rem_auto]">
      <span className="truncate font-medium" title={secret.name}>{secret.name}</span>
      <span className="col-span-2 row-start-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground sm:col-span-1 sm:row-start-auto">
        {secret.kind === "git_https" && (secret.username ? <span className="truncate font-mono text-foreground">{secret.username}</span> : <span>No username</span>)}
        {secret.kind === "git_ssh" && <><Fingerprint className="size-3.5 shrink-0" /><span className="truncate font-mono" title={secret.fingerprint}>{secret.fingerprint}</span>{secret.public_key && <CopyButton value={secret.public_key} label="Copy key" />}</>}
        {secret.kind === "s3" && <span className="min-w-0"><CopyText value={secret.access_key_id} label={`access key of ${secret.name}`} /></span>}
      </span>
      <span className="hidden text-xs text-muted-foreground sm:block">{secret.updated && secret.updated !== secret.created ? `Replaced ${timeAgo(secret.updated)}` : `Added ${timeAgo(secret.created)}`}</span>
      {canManage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8 justify-self-end" aria-label={`Actions for ${secret.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {secret.kind !== "s3" && <DropdownMenuItem onSelect={onReplace}><RefreshCw />Replace</DropdownMenuItem>}
            {secret.kind !== "s3" && <DropdownMenuSeparator />}
            <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 />Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : <span />}
    </li>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" size="sm" className="h-7 shrink-0" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { toast.error("Couldn't copy. Select the text instead."); }
    }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : label}</Button>
  );
}

/** Creating a secret, or replacing one's values. It starts from the kind, then asks only for what that kind needs. */
export function SecretComposer({ nsId, kinds: available, initial, onClose, onDone }: { nsId: string; kinds: SecretKind[]; initial: { kind?: SecretKind; editing?: Secret }; onClose: () => void; onDone: (created: Created) => void }) {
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
export function SecretReveal({ created, endpoints, onDone }: { created: Created | null; endpoints: S3RegionEndpoint[]; onDone: () => void }) {
  const s3 = created?.kind === "s3";
  // With S3 in several regions the endpoint depends on where the volumes are, so it's listed apart.
  const endpointLine = endpoints.length === 1 ? `\nAWS_ENDPOINT_URL=${endpoints[0].url}` : "";
  const text = !created ? "" : s3 ? `AWS_ACCESS_KEY_ID=${created.access_key_id}\nAWS_SECRET_ACCESS_KEY=${created.secret}${endpointLine}\nAWS_REGION=auto` : created.public_key;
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
        {s3 && endpoints.length > 1 && (
          <div className="grid gap-2 text-xs">
            <p className="text-muted-foreground">Set <span className="font-mono text-foreground">AWS_ENDPOINT_URL</span> to the endpoint of the region your volumes are in.</p>
            <S3Endpoints endpoints={endpoints} />
          </div>
        )}
        {!s3 && created?.fingerprint && <p className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground"><Fingerprint className="size-3.5" />{created.fingerprint}</p>}
        <DialogFooter><Button onClick={onDone}>{s3 ? "I've saved it" : "Done"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
