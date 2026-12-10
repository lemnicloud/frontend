import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Loader2, MoreHorizontal, Pencil, Plus, RefreshCw, ShieldAlert, Trash2, Webhook, X } from "lucide-react";
import { toast } from "sonner";
import { DocsLink } from "@/components/docs-link";
import { pb, type Service } from "@/lib/pb";
import { shortSha, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CopyText } from "@/components/service-domains";
import { CopyButton, useS3Credentials } from "@/pages/Secrets";

type WebhookKind = "github" | "gitlab" | "gitea" | "generic";

interface ServiceWebhook {
  id: string;
  name: string;
  kind: WebhookKind;
  url: string;
  created: string;
  last_delivery_at: string;
  /** Only in the response that creates or rotates it. */
  secret?: string;
}

interface WebhookDelivery {
  id: string;
  event: string;
  branch: string;
  commit: string;
  outcome: "deployed" | "ignored" | "rejected";
  message: string;
  created: string;
}

const kinds: { value: WebhookKind; label: string; explain: string }[] = [
  { value: "github", label: "GitHub", explain: "Deploys the exact commit pushed." },
  { value: "gitlab", label: "GitLab", explain: "Deploys the exact commit pushed." },
  { value: "gitea", label: "Gitea", explain: "Also its forks. Deploys the exact commit pushed." },
  { value: "generic", label: "Generic", explain: "Any tool. Deploys the latest commit on the branch." },
];
const kindLabel = (kind: WebhookKind) => kinds.find((k) => k.value === kind)?.label ?? kind;
const webhookTitle = (w: ServiceWebhook) => w.name || kindLabel(w.kind);

/** How to add the webhook on its provider. */
function SetupHint({ kind, branch, url }: { kind: WebhookKind; branch: string; url: string }) {
  const code = "font-mono text-foreground";
  switch (kind) {
    case "github":
      return <p>In your repository, open Settings, then Webhooks, and add a webhook with this payload URL. Set the content type to <span className={code}>application/json</span>, paste the secret, and send just the push event. Pushes to <span className={code}>{branch}</span> deploy.</p>;
    case "gitlab":
      return <p>In your project, open Settings, then Webhooks, and add this URL. Paste the secret as the secret token and select push events. Pushes to <span className={code}>{branch}</span> deploy.</p>;
    case "gitea":
      return <p>In your repository, open Settings, then Webhooks, and add a Gitea webhook with this URL. Set the content type to <span className={code}>application/json</span>, paste the secret, and trigger it on push events. Pushes to <span className={code}>{branch}</span> deploy.</p>;
    case "generic":
      return (
        <div className="grid gap-2">
          <p>Send a <span className={code}>POST</span> request to this URL with the secret as a bearer token. Each request deploys the latest commit on <span className={code}>{branch}</span>.</p>
          <pre className="overflow-x-auto border bg-muted/30 p-3 font-mono text-xs leading-6 whitespace-pre-wrap break-all text-foreground">{`curl -X POST ${url} \\\n  -H "Authorization: Bearer $WEBHOOK_SECRET"`}</pre>
        </div>
      );
  }
}

/** The webhook's URL and secret, the one time the secret can be copied. */
function WebhookReveal({ webhook, rotated, branch, onDone }: { webhook: ServiceWebhook | null; rotated: boolean; branch: string; onDone: () => void }) {
  return (
    <Dialog open={!!webhook} onOpenChange={(open) => { if (!open) onDone(); }}>
      <DialogContent className="sm:max-w-2xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{rotated ? `New secret for ${webhook ? webhookTitle(webhook) : ""}` : `Your ${webhook ? kindLabel(webhook.kind) : ""} webhook is ready`}</DialogTitle>
          <DialogDescription>{rotated ? "Replace the secret in your repository's webhook settings. The old one no longer works." : "Add it to your repository to deploy on every push."}</DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 border border-warning/50 bg-warning/10 p-3 text-xs">
          <ShieldAlert className="mt-px size-4 shrink-0 text-warning" />
          <span>Save the secret now. It won't be shown again. If it's lost, rotate it to get a new one.</span>
        </div>
        {webhook && (
          <div className="grid min-w-0 gap-3 text-sm">
            <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground">Payload URL</p><CopyText value={webhook.url} label="payload URL" /></div>
            <div className="min-w-0 border bg-muted/30">
              <div className="flex items-center justify-between border-b py-1 pr-1 pl-3 text-xs text-muted-foreground">Secret<CopyButton value={webhook.secret ?? ""} label="Copy" /></div>
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-6 whitespace-pre-wrap break-all">{webhook.secret}</pre>
            </div>
            <div className="text-xs text-muted-foreground"><SetupHint kind={webhook.kind} branch={branch} url={webhook.url} /></div>
          </div>
        )}
        <DialogFooter><Button onClick={onDone}>I've saved it</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Confirm({ open, onClose, title, action, destructive, pending, onConfirm, children }: { open: boolean; onClose: () => void; title: string; action: string; destructive?: boolean; pending: boolean; onConfirm: () => void; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{children}</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>{pending && <Loader2 className="animate-spin" />} {action}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A choice of provider, as cards. */
function KindPicker({ value, onChange }: { value: WebhookKind; onChange: (kind: WebhookKind) => void }) {
  return (
    <div role="radiogroup" aria-label="Provider" className="grid min-w-0 gap-2 sm:grid-cols-2">
      {kinds.map((k) => (
        <label key={k.value} className={cn("flex cursor-pointer flex-col border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", value === k.value ? "border-primary bg-primary/5" : "hover:bg-muted/30")}>
          <input type="radio" name="webhook-kind" value={k.value} checked={value === k.value} onChange={() => onChange(k.value)} className="sr-only" />
          <span className="text-sm font-medium">{k.label}</span>
          <span className="mt-0.5 text-xs text-muted-foreground">{k.explain}</span>
        </label>
      ))}
    </div>
  );
}

const outcomeStyle: Record<WebhookDelivery["outcome"], string> = {
  deployed: "text-primary",
  ignored: "text-muted-foreground",
  rejected: "text-destructive",
};
const outcomeLabel: Record<WebhookDelivery["outcome"], string> = { deployed: "Deployed", ignored: "Ignored", rejected: "Not deployed" };

function Deliveries({ serviceId, webhookId }: { serviceId: string; webhookId: string }) {
  const deliveries = useQuery({
    queryKey: ["webhook-deliveries", serviceId, webhookId],
    queryFn: () => pb.send<WebhookDelivery[]>(`/api/services/${serviceId}/webhooks/${webhookId}/deliveries`, {}),
    refetchInterval: 15000,
  });
  if (deliveries.isError) return <p className="text-sm text-muted-foreground">Couldn't load recent deliveries.</p>;
  if (!deliveries.data) return null;
  if (deliveries.data.length === 0) return <p className="text-sm text-muted-foreground">No deliveries yet. They appear here once your repository sends one.</p>;
  return (
    <div className="min-w-0 overflow-x-auto border">
      <Table>
        <TableHeader>
          <TableRow><TableHead>Received</TableHead><TableHead>Event</TableHead><TableHead>Commit</TableHead><TableHead>Result</TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {deliveries.data.map((d) => (
            <TableRow key={d.id}>
              <TableCell className="whitespace-nowrap text-muted-foreground" title={d.created}>{timeAgo(d.created)}</TableCell>
              <TableCell className="whitespace-nowrap">{d.event || "—"}{d.branch && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{d.branch}</span>}</TableCell>
              <TableCell className="font-mono text-xs">{d.commit ? shortSha(d.commit) : "—"}</TableCell>
              <TableCell className="min-w-48"><span className={cn("font-medium", outcomeStyle[d.outcome])}>{outcomeLabel[d.outcome]}</span>{d.message && <span className="ml-1.5 text-muted-foreground">{d.message}</span>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The form that adds a webhook: a provider, and a name to tell it apart from the others. */
function AddWebhook({ pending, onAdd, onCancel }: { pending: boolean; onAdd: (kind: WebhookKind, name: string) => void; onCancel: () => void }) {
  const [kind, setKind] = useState<WebhookKind>("github");
  const [name, setName] = useState("");
  return (
    <form className="grid min-w-0 gap-3 border border-dashed border-primary/50 bg-primary/5 p-3" onSubmit={(e) => { e.preventDefault(); onAdd(kind, name.trim()); }}>
      <KindPicker value={kind} onChange={setKind} />
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="webhook-name" className="text-xs">Name <span className="font-normal text-muted-foreground">Optional</span></Label>
        <Input id="webhook-name" className="bg-background sm:max-w-sm" value={name} maxLength={64} onChange={(e) => setName(e.target.value)} placeholder={kindLabel(kind)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}><X /> Cancel</Button>
        <Button type="submit" size="sm" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Create webhook</Button>
      </div>
    </form>
  );
}

/** One webhook: its URL, and when opened, how to set it up and what it delivered. */
function WebhookItem({ service, webhook: w, canManage, onRevealed }: { service: Service; webhook: ServiceWebhook; canManage: boolean; onRevealed: (w: ServiceWebhook, rotated: boolean) => void }) {
  const cache = useQueryClient();
  const key = ["webhooks", service.id];
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<"rotate" | "delete" | null>(null);
  const [renaming, setRenaming] = useState(false);
  // Set as Rename is chosen, so the closing menu leaves focus in the name field.
  const keepFocus = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  // After the menu has closed: focusing while it's open loses the focus as it closes.
  useEffect(() => {
    if (!renaming) return;
    const frame = requestAnimationFrame(() => { nameInput.current?.focus(); nameInput.current?.select(); });
    return () => cancelAnimationFrame(frame);
  }, [renaming]);
  const [name, setName] = useState(w.name);
  const replace = (next: ServiceWebhook) => cache.setQueryData<ServiceWebhook[]>(key, (list) => list?.map((x) => (x.id === next.id ? { ...next, secret: undefined } : x)));
  const update = useMutation({
    mutationFn: (body: { kind?: WebhookKind; name?: string }) => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhooks/${w.id}`, { method: "PATCH", body }),
    onSuccess: (next) => { replace(next); setRenaming(false); toast.success("Webhook updated."); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rotate = useMutation({
    mutationFn: () => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhooks/${w.id}/rotate`, { method: "POST" }),
    onSuccess: (next) => { setConfirming(null); replace(next); onRevealed(next, true); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/webhooks/${w.id}`, { method: "DELETE" }),
    onSuccess: () => { setConfirming(null); cache.setQueryData<ServiceWebhook[]>(key, (list) => list?.filter((x) => x.id !== w.id)); toast.success("Webhook deleted."); },
    onError: (e: Error) => toast.error(e.message),
  });
  const title = webhookTitle(w);
  return (
    <li className="min-w-0 border bg-card">
      <div className="flex min-w-0 items-start gap-2 p-3">
        <button type="button" aria-expanded={open} aria-controls={`webhook-${w.id}`} onClick={() => setOpen(!open)} className="mt-0.5 shrink-0 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label={`${open ? "Hide" : "Show"} details for ${title}`}>
          <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {renaming ? (
              <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); update.mutate({ name: name.trim() }); }}>
                <Input className="h-8 min-w-0 flex-1 sm:max-w-xs" value={name} maxLength={64} onChange={(e) => setName(e.target.value)} placeholder={kindLabel(w.kind)} aria-label="Name" ref={nameInput} />
                <Button type="submit" size="sm" disabled={update.isPending}>Save</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => { setRenaming(false); setName(w.name); }}>Cancel</Button>
              </form>
            ) : (
              <>
                <button type="button" onClick={() => setOpen(!open)} className="min-w-0 truncate text-left text-sm font-medium">{title}</button>
                {w.name && <span className="shrink-0 text-xs text-muted-foreground">{kindLabel(w.kind)}</span>}
              </>
            )}
          </div>
          <div className="mt-1 min-w-0 text-xs text-muted-foreground"><CopyText value={w.url} label={`URL of ${title}`} /></div>
          <p className="mt-1 text-xs text-muted-foreground">{w.last_delivery_at ? `Last delivery ${timeAgo(w.last_delivery_at)}` : "No deliveries yet"}</p>
        </div>
        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Actions for ${title}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" onCloseAutoFocus={(e) => { if (keepFocus.current) { e.preventDefault(); keepFocus.current = false; } }}>
              <DropdownMenuItem onSelect={() => { keepFocus.current = true; setName(w.name); setRenaming(true); }}><Pencil /> Rename</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirming("rotate")}><RefreshCw /> Rotate secret</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming("delete")}><Trash2 /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {open && (
        <div id={`webhook-${w.id}`} className="grid min-w-0 gap-4 border-t p-3 sm:pl-9">
          {canManage && (
            <div className="grid min-w-0 gap-1.5 sm:max-w-48">
              <p className="text-xs text-muted-foreground">Provider</p>
              <Select value={w.kind} onValueChange={(k) => update.mutate({ kind: k as WebhookKind })} disabled={update.isPending}>
                <SelectTrigger size="sm" className="w-full" aria-label={`Provider of ${title}`}><SelectValue /></SelectTrigger>
                <SelectContent>{kinds.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="text-xs text-muted-foreground"><SetupHint kind={w.kind} branch={service.ref || service.git_default_branch || "the default branch"} url={w.url} /></div>
          <section className="grid min-w-0 gap-2">
            <h3 className="text-sm font-medium">Recent deliveries</h3>
            <Deliveries serviceId={service.id} webhookId={w.id} />
          </section>
        </div>
      )}
      <Confirm open={confirming === "rotate"} onClose={() => setConfirming(null)} title={`Rotate the secret of ${title}?`} action="Rotate secret" pending={rotate.isPending} onConfirm={() => rotate.mutate()}>
        The current secret stops working right away. Pushes through this webhook won't deploy until you update it in your repository with the new one.
      </Confirm>
      <Confirm open={confirming === "delete"} onClose={() => setConfirming(null)} title={`Delete ${title}?`} action="Delete webhook" destructive pending={remove.isPending} onConfirm={() => remove.mutate()}>
        Pushes through this webhook will no longer deploy this service. Remove it from your repository too.
      </Confirm>
    </li>
  );
}

/** Webhooks that redeploy the service when its branch is pushed, as many as it needs. */
export function WebhookCard({ service }: { service: Service }) {
  const { canManage } = useS3Credentials(service.namespace);
  const cache = useQueryClient();
  const key = ["webhooks", service.id];
  const webhooks = useQuery({
    queryKey: key,
    queryFn: () => pb.send<ServiceWebhook[]>(`/api/services/${service.id}/webhooks`, {}),
  });
  const [adding, setAdding] = useState(false);
  const [revealed, setRevealed] = useState<ServiceWebhook | null>(null);
  const [rotated, setRotated] = useState(false);
  const reveal = (w: ServiceWebhook, isRotation: boolean) => { setRotated(isRotation); setRevealed(w); };
  const create = useMutation({
    mutationFn: ({ kind, name }: { kind: WebhookKind; name: string }) => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhooks`, { method: "POST", body: { kind, name } }),
    onSuccess: (w) => { cache.setQueryData<ServiceWebhook[]>(key, (list) => [...(list ?? []), { ...w, secret: undefined }]); setAdding(false); reveal(w, false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const list = webhooks.data ?? [];
  // GitHub follow-default services legitimately carry an empty ref.
  const branch = service.ref || service.git_default_branch || "the default branch";
  return (
    <div className="flex min-w-0 flex-col gap-4 border py-4">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2"><Webhook className="size-4 text-primary" />Webhooks<DocsLink path="services/webhooks/" topic="Webhooks" /></CardTitle>
          <CardDescription className="mt-1.5">Deploy this service automatically when <span className="font-mono">{branch}</span> is pushed.</CardDescription>
        </div>
        {canManage && webhooks.isSuccess && !adding && <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Add webhook</Button>}
      </CardHeader>
      <CardContent className="grid min-w-0 gap-3">
        {webhooks.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Webhooks couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void webhooks.refetch()}>Retry</Button></div>
        ) : webhooks.isPending ? null : (
          <>
            {list.length > 0 && (
              <ul className="grid min-w-0 gap-2">
                {list.map((w) => <WebhookItem key={w.id} service={service} webhook={w} canManage={canManage} onRevealed={reveal} />)}
              </ul>
            )}
            {canManage && adding && (
              <AddWebhook pending={create.isPending} onAdd={(kind, name) => create.mutate({ kind, name })} onCancel={() => setAdding(false)} />
            )}
            {list.length === 0 && !adding && <p className="text-sm text-muted-foreground">{canManage ? "No webhooks yet." : "No webhooks are set up. Members who edit services can add them."}</p>}
          </>
        )}
      </CardContent>
      <WebhookReveal webhook={revealed} rotated={rotated} branch={branch} onDone={() => setRevealed(null)} />
    </div>
  );
}
