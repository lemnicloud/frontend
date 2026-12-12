import { DocsLink } from "@/components/docs-link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Globe, Loader2, MoreHorizontal, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type CustomDomain, type Namespace, type Service } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyPanel, HostLine } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

const labels: Record<CustomDomain["status"], string> = {
  pending: "Waiting for DNS", configuring: "Setting up HTTPS", ready: "Ready", attention: "Needs attention",
};


const live = (d: CustomDomain) => !!d.verified_at && !d.dns_failed_since;

/** A domain belongs to one owner: a service or a page. */
export type DomainOwner = { kind: "service" | "page"; id: string };
const noun = (owner: DomainOwner) => owner.kind === "page" ? "page" : "service";
const apiBase = (owner: DomainOwner) => `/api/${owner.kind === "service" ? "services" : "pages"}/${owner.id}/domains`;
const ownerFilter = (owner: DomainOwner) => owner.kind === "page" ? "page = {:id}" : "service = {:id}";

/** An owner's custom domains as links, for its overview. One not ready yet says why instead. */
export function CustomDomainLinks({ owner }: { owner: DomainOwner }) {
  const domains = useQuery({
    queryKey: ["domains", owner.kind, owner.id],
    refetchInterval: 60_000,
    queryFn: () => pb.collection("domains").getFullList<CustomDomain>({ filter: pb.filter(ownerFilter(owner), { id: owner.id }), sort: "created" }),
  });
  const list = domains.data ?? [];
  if (list.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {list.map((d) => (
        <li key={d.id}>
          {d.status === "ready"
            ? <div className="border bg-muted/20 p-3"><HostLine host={d.hostname} href={`https://${d.hostname}`} label={d.hostname} /></div>
            : <div className="flex items-center gap-2 border bg-muted/20 p-3"><HostLine className="flex-1 text-muted-foreground" host={d.hostname} label={d.hostname} /><span className="shrink-0 text-xs text-muted-foreground">{labels[d.status]}</span></div>}
        </li>
      ))}
    </ul>
  );
}

export function ServiceDomains({ service, namespace, host }: { service: Service; namespace: Namespace; host: string }) {
  return <DomainsPanel owner={{ kind: "service", id: service.id }} namespace={namespace} host={host} />;
}

/** One owner's domains: a service's or a page's. */
export function DomainsPanel({ owner, namespace, host }: { owner: DomainOwner; namespace: Namespace; host: string }) {
  const cache = useQueryClient();
  const me = currentUser();
  const canManage = !!me?.approved && (!!me.superadmin || !!namespace.admins?.includes(me.id));
  const key = ["domains", owner.kind, owner.id];
  const domains = useQuery({
    queryKey: key, refetchInterval: 60_000,
    queryFn: () => pb.collection("domains").getFullList<CustomDomain>({ filter: pb.filter(ownerFilter(owner), { id: owner.id }), sort: "created" }),
  });
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const list = domains.data ?? [];
  return <div className="flex min-w-0 flex-col gap-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="flex flex-wrap items-center gap-3 text-lg font-medium">Custom Domains<DocsLink path="domains-and-networks/#add-a-custom-domain" topic="Custom domains" /></h2><p className="mt-1 text-sm text-muted-foreground">Serve this {noun(owner)} on your own domains, with HTTPS.</p></div>
      {canManage && <AddDomain owner={owner} host={host} refresh={refresh} />}
    </div>
    {!canManage && <p className="text-sm text-muted-foreground">Only approved namespace administrators can change domains.</p>}
    {domains.isLoading ? <Skeleton className="h-40" />
      : domains.isError ? <Card><CardContent className="flex items-center gap-3 py-6"><p>Couldn't load custom domains.</p><Button variant="outline" onClick={() => domains.refetch()}>Retry</Button></CardContent></Card>
      : list.length === 0 ? <EmptyPanel icon={Globe} title="No custom domains yet" description="Add a domain such as app.example.com or example.com, then add its DNS records. Your default address keeps working." />
      : <>
        {host && <DefaultAddress host={host} domains={list} owner={owner} canManage={canManage} refresh={refresh} />}
        <Card className="min-w-0 gap-0 py-0"><ul className="divide-y">{list.map((domain) => <DomainRow key={domain.id} domain={domain} host={host} owner={owner} canManage={canManage} refresh={refresh} />)}</ul></Card>
      </>}
  </div>;
}

function AddDomain({ owner, host, refresh }: { owner: DomainOwner; host: string; refresh: () => unknown }) {
  const [open, setOpen] = useState(false);
  const [hostname, setHostname] = useState("");
  const add = useMutation({
    mutationFn: () => pb.send<CustomDomain>(apiBase(owner), { method: "POST", body: { hostname } }),
    onSuccess: (domain) => { setOpen(false); setHostname(""); refresh(); toast.success(domain.apex ? "Domain added. Now add its DNS records." : "Domain added. Now add its DNS record."); },
    onError: (error: Error) => toast.error(error.message),
  });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button disabled={!host}><Plus /> Add domain</Button></DialogTrigger>
    <DialogContent>
      <form onSubmit={(event) => { event.preventDefault(); add.mutate(); }} className="grid gap-4">
        <DialogHeader><DialogTitle>Add a domain</DialogTitle><DialogDescription>Enter a domain you control, such as app.example.com or example.com. Wildcards aren't supported.</DialogDescription></DialogHeader>
        <div className="grid gap-2"><Label htmlFor="custom-domain">Domain</Label><Input id="custom-domain" value={hostname} onChange={(event) => setHostname(event.target.value)} placeholder="app.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={253} /></div>
        <DialogFooter><Button type="submit" disabled={add.isPending || !hostname.trim()}>{add.isPending && <Loader2 className="animate-spin" />} Add domain</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function DefaultAddress({ host, domains, owner, canManage, refresh }: { host: string; domains: CustomDomain[]; owner: DomainOwner; canManage: boolean; refresh: () => unknown }) {
  const current = domains.find((d) => d.redirect_default);
  const choices = domains.filter((d) => live(d) || d.redirect_default);
  const change = useMutation({
    mutationFn: (value: string) => value === "serve"
      ? pb.send(`${apiBase(owner)}/${current!.id}/redirect`, { method: "PUT", body: { enabled: false } })
      : pb.send(`${apiBase(owner)}/${value}/redirect`, { method: "PUT", body: { enabled: true } }),
    onSuccess: () => { refresh(); toast.success("Default address updated."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const paused = current && !live(current);
  return <Card className="min-w-0 py-4"><CardContent className="flex flex-wrap items-center justify-between gap-3 px-4">
    <div className="min-w-0"><p className="text-sm font-medium">Default address</p><HostLine className="mt-1 text-muted-foreground" host={host} href={`https://${host}`} label="default address" /></div>
    <div className="grid w-full gap-1 sm:w-auto sm:justify-items-end">
      <Select value={current?.id ?? "serve"} onValueChange={(value) => change.mutate(value)} disabled={!canManage || change.isPending || (choices.length === 0 && !current)}>
        <SelectTrigger className="w-full sm:w-80" aria-label="Default address behavior"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="serve">{owner.kind === "page" ? "Serves the site" : "Serves the app"}</SelectItem>
          {choices.map((d) => <SelectItem key={d.id} value={d.id}>Redirects to {d.hostname}</SelectItem>)}
        </SelectContent>
      </Select>
      {(!current || paused) && <p className="text-xs text-muted-foreground">{paused ? `Paused until ${current.hostname} is verified again.` : choices.length ? "You can redirect it to a ready domain." : "A domain must be verified before you can redirect to it."}</p>}
    </div>
  </CardContent></Card>;
}

function DomainRow({ domain, host, owner, canManage, refresh }: { domain: CustomDomain; host: string; owner: DomainOwner; canManage: boolean; refresh: () => unknown }) {
  const base = `${apiBase(owner)}/${domain.id}`;
  const what = owner.kind === "page" ? "site" : "app";
  const ready = domain.status === "ready";
  const [showDNS, setShowDNS] = useState(false);
  const [dialog, setDialog] = useState<"" | "certificate" | "automatic" | "method" | "remove">("");
  const close = () => setDialog("");
  const done = (message: string) => () => { close(); refresh(); toast.success(message); };
  const fail = (error: Error) => toast.error(error.message);
  const check = useMutation({
    mutationFn: () => pb.send<CustomDomain>(`${base}/check`, { method: "POST" }),
    onSuccess: (result) => { refresh(); live(result) ? toast.success("DNS verified. HTTPS is being set up.") : toast.error(result.last_error || "DNS isn't ready yet."); },
    onError: fail,
  });
  const method = useMutation({
    mutationFn: (next: CustomDomain["verification_method"]) => pb.send(`${base}/verification`, { method: "PUT", body: { method: next } }),
    onSuccess: done("Verification method changed. Add the new DNS record, then check DNS."), onError: fail,
  });
  const automatic = useMutation({ mutationFn: () => pb.send(`${base}/certificate`, { method: "DELETE" }), onSuccess: done("Switched to automatic HTTPS."), onError: fail });
  const remove = useMutation({ mutationFn: () => pb.send(base, { method: "DELETE" }), onSuccess: done("Domain removed."), onError: fail });

  const checkedAt = domain.last_checked_at ? Date.parse(domain.last_checked_at) : 0;
  const [coolingDown, setCoolingDown] = useState(false);
  useEffect(() => {
    const remaining = checkedAt + 30_000 - Date.now();
    setCoolingDown(remaining > 0);
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setCoolingDown(false), remaining);
    return () => window.clearTimeout(timer);
  }, [checkedAt]);

  const uploaded = domain.certificate_mode === "uploaded";
  const otherMethod = domain.verification_method === "txt" ? "cname" : "txt";
  const checkButton = <Button variant="outline" size="sm" disabled={check.isPending || coolingDown || !host} onClick={() => check.mutate()}>{check.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {coolingDown ? "Checked just now" : "Check DNS"}</Button>;

  return <li className="grid min-w-0 gap-4 p-4">
    <div className="flex min-w-0 items-start gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {ready
            ? <a href={`https://${domain.hostname}`} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 break-all font-mono text-sm hover:underline">{domain.hostname}<ExternalLink className="size-3.5 shrink-0 text-muted-foreground" /></a>
            : <span className="min-w-0 break-all font-mono text-sm">{domain.hostname}</span>}
          <span role="status" className={cn("border px-1.5 py-0.5 text-[11px] leading-none", domain.status === "attention" ? "border-destructive/40 text-destructive" : ready ? "text-muted-foreground" : "border-warning/40 text-warning")}>{labels[domain.status]}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {uploaded ? `Your certificate, expires ${new Date(domain.certificate_expires_at).toLocaleDateString()}` : "Automatic HTTPS"}
          {domain.redirect_default && " · Default address redirects here"}
        </p>
      </div>
      {canManage && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${domain.hostname}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {ready && <DropdownMenuItem onSelect={() => setShowDNS((v) => !v)}>{showDNS ? "Hide DNS records" : "Show DNS records"}</DropdownMenuItem>}
          {ready && <DropdownMenuItem disabled={coolingDown} onSelect={() => check.mutate()}>Check DNS now</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setDialog("certificate")}>{uploaded ? "Replace certificate" : "Use your own certificate"}</DropdownMenuItem>
          {uploaded && <DropdownMenuItem onSelect={() => setDialog("automatic")}>Use automatic HTTPS</DropdownMenuItem>}
          {!domain.apex && <DropdownMenuItem onSelect={() => live(domain) ? setDialog("method") : method.mutate(otherMethod)}>{otherMethod === "txt" ? "Verify with a TXT record instead" : "Verify with a CNAME instead"}</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("remove")}><Trash2 /> Remove</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>}
    </div>

    {domain.last_error && !ready && <p className={cn("rounded-md border px-3 py-2 text-sm", domain.status === "attention" ? "border-destructive/40 bg-destructive/5 text-destructive" : "text-muted-foreground")}>{domain.last_error}</p>}
    {domain.last_error && ready && <p className="text-sm text-muted-foreground">{domain.last_error}</p>}

    {(!ready || showDNS) && <div className="grid min-w-0 gap-3 sm:pl-5">
      {!ready && <p className="text-sm font-medium">1. Add {domain.verification_method === "txt" ? "these DNS records" : "this DNS record"} at your DNS provider</p>}
      {!live(domain) && canManage && !domain.apex && <Tabs value={domain.verification_method || "cname"} onValueChange={(value) => method.mutate(value as CustomDomain["verification_method"])}>
        <TabsList><TabsTrigger value="cname" disabled={method.isPending}>CNAME</TabsTrigger><TabsTrigger value="txt" disabled={method.isPending}>CNAME + TXT (Cloudflare Proxy)</TabsTrigger></TabsList>
      </Tabs>}
      <DNSRecords domain={domain} host={host} />
      {domain.apex ? <div className="grid gap-1 text-xs text-muted-foreground">
        <p>A root domain can't hold a regular CNAME. Your DNS provider needs to support CNAME flattening, which Cloudflare applies automatically at the root, or an ALIAS or ANAME record. Add the CNAME above as one of those.</p>
        <p>Flattening hides the CNAME, so the TXT record proves you own the domain. Keep it: it's checked regularly.</p>
      </div> : <p className="text-xs text-muted-foreground">{domain.verification_method === "txt"
        ? "The TXT record proves you own the domain, so you can turn on Cloudflare Proxy once it's verified. Keep the TXT record: it's checked regularly."
        : "Keep the record DNS-only (proxy off). Using Cloudflare's proxy? Switch to CNAME + TXT."}</p>}
      {!ready && <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium">2.</p>
        {canManage && checkButton}
        <p className="text-xs text-muted-foreground">{domain.last_checked_at ? `Last checked ${timeAgo(domain.last_checked_at)}.` : "We also check automatically every few minutes."} DNS changes can take a while to appear.</p>
      </div>}
    </div>}

    <CertificateDialog open={dialog === "certificate"} onOpenChange={(open) => setDialog(open ? "certificate" : "")} domain={domain} url={`${base}/certificate`} refresh={refresh} />
    <Confirm open={dialog === "automatic"} onClose={close} title="Use automatic HTTPS?" action="Use automatic HTTPS" pending={automatic.isPending} onConfirm={() => automatic.mutate()}>
      Your certificate and key will be deleted. Automatic certificates need DNS to point straight to us, without a proxy.
    </Confirm>
    <Confirm open={dialog === "method"} onClose={close} title={`Verify with ${otherMethod === "txt" ? "a TXT record" : "a CNAME"}?`} action="Switch" pending={method.isPending} onConfirm={() => method.mutate(otherMethod)}>
      {domain.hostname} stops serving traffic until the new record is verified. Add the new record first if you can.
    </Confirm>
    <Confirm open={dialog === "remove"} onClose={close} title={`Remove ${domain.hostname}?`} action="Remove domain" destructive pending={remove.isPending} onConfirm={() => remove.mutate()}>
      It will stop reaching this {noun(owner)} within a minute.{domain.redirect_default && ` The default address will serve the ${what} again.`} Remove its DNS records at your provider too.
    </Confirm>
  </li>;
}

function DNSRecords({ domain, host }: { domain: CustomDomain; host: string }) {
  // At a root domain, the CNAME is flattened, or added as an ALIAS or ANAME record.
  const rows: [string, string, string][] = [[domain.apex ? "CNAME / ALIAS" : "CNAME", domain.hostname, host]];
  if (domain.verification_method === "txt") rows.push(["TXT", `_angelbase.${domain.hostname}`, domain.verification_token]);
  return <div className="min-w-0 overflow-x-auto rounded-md border">
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-muted-foreground"><tr className="border-b"><th className="px-3 py-2 font-normal">Type</th><th className="px-3 py-2 font-normal">Name</th><th className="px-3 py-2 font-normal">Value</th></tr></thead>
      <tbody>{rows.map(([type, name, value]) => <tr key={type} className="border-b last:border-0 align-top">
        <td className="px-3 py-2 font-mono">{type}</td>
        <td className="px-3 py-2"><CopyText value={name} label={`${type} name`} /></td>
        <td className="px-3 py-2"><CopyText value={value} label={`${type} value`} /></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export function CopyText({ value, label }: { value: string; label: string }) {
  return <span className="flex min-w-0 items-start gap-1">
    <span className="min-w-0 break-all font-mono">{value || "Unavailable"}</span>
    <Button variant="ghost" size="icon" className="-my-1.5 size-7 shrink-0" disabled={!value} aria-label={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(value); toast.success("Copied"); } catch { toast.error("Couldn't copy"); } }}><Copy className="size-3.5" /></Button>
  </span>;
}

function Confirm({ open, onClose, title, action, destructive, pending, onConfirm, children }: { open: boolean; onClose: () => void; title: string; action: string; destructive?: boolean; pending: boolean; onConfirm: () => void; children: React.ReactNode }) {
  return <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{children}</DialogDescription></DialogHeader>
      <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>{pending && <Loader2 className="animate-spin" />} {action}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function CertificateDialog({ open, onOpenChange, domain, url, refresh }: { open: boolean; onOpenChange: (open: boolean) => void; domain: CustomDomain; url: string; refresh: () => unknown }) {
  const [certificate, setCertificate] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const upload = useMutation({
    mutationFn: () => pb.send(url, { method: "PUT", body: { certificate, private_key: privateKey } }),
    onSuccess: () => { onOpenChange(false); setCertificate(""); setPrivateKey(""); refresh(); toast.success("Certificate uploaded. It will be live within a minute."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const field = (id: string, label: string, hint: string, value: string, set: (value: string) => void, placeholder: string, accept: string) => <div className="grid min-w-0 gap-2">
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Button type="button" variant="ghost" size="sm" asChild><label className="cursor-pointer"><Upload /> Choose file<input type="file" accept={accept} className="sr-only" onChange={async (event) => { const file = event.target.files?.[0]; if (file) set(await file.text()); }} /></label></Button>
    </div>
    <Textarea id={id} value={value} onChange={(event) => set(event.target.value)} placeholder={placeholder} className="h-28 field-sizing-fixed resize-none font-mono text-xs" spellCheck={false} autoComplete="off" required />
    <p className="text-xs text-muted-foreground">{hint}</p>
  </div>;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <form onSubmit={(event) => { event.preventDefault(); upload.mutate(); }} className="grid min-w-0 gap-4">
        <DialogHeader><DialogTitle>Use your own certificate</DialogTitle><DialogDescription>For {domain.hostname}. Any certificate that covers it works, including a Cloudflare Origin certificate. You'll need to renew it yourself.</DialogDescription></DialogHeader>
        {field(`cert-${domain.id}`, "Certificate", "PEM. Your certificate first, then any intermediates.", certificate, setCertificate, "-----BEGIN CERTIFICATE-----", ".pem,.crt,.cer")}
        {field(`key-${domain.id}`, "Private key", "PEM, not password protected. Stored encrypted, never shown again.", privateKey, setPrivateKey, "-----BEGIN PRIVATE KEY-----", ".pem,.key")}
        <DialogFooter><Button type="submit" disabled={upload.isPending || !certificate.trim() || !privateKey.trim()}>{upload.isPending && <Loader2 className="animate-spin" />} Upload</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
