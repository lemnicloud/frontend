import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, ShieldAlert, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { pb, type Service } from "@/lib/pb";
import { shortSha, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CopyText } from "@/components/service-domains";
import { CopyButton, useS3Credentials } from "@/pages/Secrets";

type WebhookKind = "github" | "gitlab" | "gitea" | "generic";

interface ServiceWebhook {
  id: string;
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
  { value: "gitea", label: "Gitea", explain: "Also Forgejo. Deploys the exact commit pushed." },
  { value: "generic", label: "Generic", explain: "Any tool. Deploys the latest commit on the branch." },
];
const kindLabel = (kind: WebhookKind) => kinds.find((k) => k.value === kind)?.label ?? kind;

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
          <DialogTitle>{rotated ? "Your new secret" : `Your ${webhook ? kindLabel(webhook.kind) : ""} webhook is ready`}</DialogTitle>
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
    queryFn: () => pb.send<WebhookDelivery[]>(`/api/services/${serviceId}/webhook/deliveries`, {}),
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

/** A webhook that redeploys the service when its branch is pushed. */
export function WebhookCard({ service }: { service: Service }) {
  const { canManage } = useS3Credentials(service.namespace);
  const cache = useQueryClient();
  const key = ["webhook", service.id];
  const webhook = useQuery({
    queryKey: key,
    // No webhook is a 404, which reads as none.
    queryFn: () => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhook`, {}).catch((e) => { if (e?.status === 404) return null; throw e; }),
  });
  const [kind, setKind] = useState<WebhookKind>("github");
  const [revealed, setRevealed] = useState<ServiceWebhook | null>(null);
  const [rotated, setRotated] = useState(false);
  const [confirming, setConfirming] = useState<"rotate" | "delete" | null>(null);
  const done = (w: ServiceWebhook, isRotation = false) => { cache.setQueryData(key, { ...w, secret: undefined }); if (w.secret) { setRotated(isRotation); setRevealed(w); } };
  const save = useMutation({
    mutationFn: (k: WebhookKind) => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhook`, { method: "PUT", body: { kind: k } }),
    onSuccess: (w) => { done(w); if (!w.secret) toast.success(`Now set up for ${kindLabel(w.kind)}.`); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rotate = useMutation({
    mutationFn: () => pb.send<ServiceWebhook>(`/api/services/${service.id}/webhook/rotate`, { method: "POST" }),
    onSuccess: (w) => { setConfirming(null); done(w, true); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/webhook`, { method: "DELETE" }),
    onSuccess: () => { setConfirming(null); cache.setQueryData(key, null); toast.success("Webhook deleted."); },
    onError: (e: Error) => toast.error(e.message),
  });
  const w = webhook.data;
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Webhook className="size-4 text-primary" />Deploy webhook</CardTitle>
        <CardDescription>Deploy this service automatically when <span className="font-mono">{service.ref}</span> is pushed.</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-5">
        {webhook.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">The webhook couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void webhook.refetch()}>Retry</Button></div>
        ) : webhook.isPending ? null : !w ? (
          canManage ? (
            <form className="grid min-w-0 gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(kind); }}>
              <KindPicker value={kind} onChange={setKind} />
              <div className="flex justify-end"><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Create webhook</Button></div>
            </form>
          ) : <p className="text-sm text-muted-foreground">No webhook is set up. Members who edit services can add one.</p>
        ) : (
          <>
            <div className="grid min-w-0 gap-4 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
              <div className="min-w-0">
                <p className="mb-1 text-xs text-muted-foreground">Provider</p>
                {canManage ? (
                  <Select value={w.kind} onValueChange={(k) => save.mutate(k as WebhookKind)} disabled={save.isPending}>
                    <SelectTrigger size="sm" className="w-full" aria-label="Provider"><SelectValue /></SelectTrigger>
                    <SelectContent>{kinds.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
                  </Select>
                ) : <p className="font-medium">{kindLabel(w.kind)}</p>}
              </div>
              <div className="min-w-0"><p className="mb-1 text-xs text-muted-foreground">Payload URL</p><div className="pt-1"><CopyText value={w.url} label="payload URL" /></div></div>
            </div>
            <div className="text-xs text-muted-foreground"><SetupHint kind={w.kind} branch={service.ref} url={w.url} /></div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <p className="text-xs text-muted-foreground">{w.last_delivery_at ? `Last delivery ${timeAgo(w.last_delivery_at)}` : "No deliveries yet"}</p>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirming("rotate")}><RefreshCw /> Rotate secret</Button>
                  <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirming("delete")}><Trash2 /> Delete</Button>
                </div>
              )}
            </div>
            <section className="grid min-w-0 gap-2">
              <h3 className="text-sm font-medium">Recent deliveries</h3>
              <Deliveries serviceId={service.id} webhookId={w.id} />
            </section>
          </>
        )}
      </CardContent>
      <WebhookReveal webhook={revealed} rotated={rotated} branch={service.ref} onDone={() => setRevealed(null)} />
      <Confirm open={confirming === "rotate"} onClose={() => setConfirming(null)} title="Rotate the secret?" action="Rotate secret" pending={rotate.isPending} onConfirm={() => rotate.mutate()}>
        The current secret stops working right away. Pushes won't deploy until you update the webhook in your repository with the new one.
      </Confirm>
      <Confirm open={confirming === "delete"} onClose={() => setConfirming(null)} title="Delete the webhook?" action="Delete webhook" destructive pending={remove.isPending} onConfirm={() => remove.mutate()}>
        Pushes will no longer deploy this service. Remove the webhook from your repository too.
      </Confirm>
    </Card>
  );
}
