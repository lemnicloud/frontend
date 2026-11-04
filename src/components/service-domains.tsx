import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Globe, Loader2, Plus, RefreshCw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type CustomDomain, type Namespace, type Service } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const labels: Record<CustomDomain["status"], string> = {
  pending: "Waiting for DNS", configuring: "Configuring HTTPS", ready: "Ready", attention: "Needs attention",
};

export function ServiceDomains({ service, namespace, host }: { service: Service; namespace: Namespace; host: string }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [hostname, setHostname] = useState("");
  const me = currentUser();
  const canManage = !!me?.verified && !!namespace.admins?.includes(me.id);
  const key = ["domains", service.id];
  const domains = useQuery({
    queryKey: key, refetchInterval: 5000,
    queryFn: () => pb.collection("domains").getFullList<CustomDomain>({ filter: pb.filter("service = {:id}", { id: service.id }), sort: "created" }),
  });
  const refresh = () => cache.invalidateQueries({ queryKey: key });
  const add = useMutation({
    mutationFn: () => pb.send<CustomDomain>(`/api/services/${service.id}/domains`, { method: "POST", body: { hostname } }),
    onSuccess: () => { setOpen(false); setHostname(""); refresh(); toast.success("Domain added. Set the CNAME record, then check DNS."); },
    onError: (error: Error) => toast.error(error.message),
  });
  return <div className="flex min-w-0 flex-col gap-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 className="text-lg font-medium">Custom Domains</h2><p className="mt-1 text-sm text-muted-foreground">Connect your own subdomains to this service. HTTPS is managed automatically, or you can upload your own certificate.</p></div>
      {canManage && <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button disabled={!host}><Plus /> Add domain</Button></DialogTrigger>
        <DialogContent>
          <form onSubmit={(event) => { event.preventDefault(); add.mutate(); }} className="grid gap-4">
            <DialogHeader><DialogTitle>Add custom domain</DialogTitle><DialogDescription>Use a subdomain such as app.example.com. Apex domains and wildcards aren't supported yet.</DialogDescription></DialogHeader>
            <div className="grid gap-2"><Label htmlFor="custom-domain">Hostname</Label><Input id="custom-domain" value={hostname} onChange={(event) => setHostname(event.target.value)} placeholder="app.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={253} /></div>
            <p className="text-sm text-muted-foreground">You'll point a CNAME record to <span className="break-all font-mono">{host}</span>. Behind a DNS proxy, you can verify with a TXT record instead.</p>
            <DialogFooter><Button type="submit" disabled={add.isPending || !hostname.trim()}>{add.isPending && <Loader2 className="animate-spin" />} Add domain</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>}
    </div>
    {!canManage && <p className="text-sm text-muted-foreground">A verified namespace administrator can add, check, and remove domains.</p>}
    {domains.isLoading ? <Skeleton className="h-40" /> : domains.isError ? <Card><CardContent className="flex items-center gap-3 py-6"><p>Couldn't load custom domains.</p><Button variant="outline" onClick={() => domains.refetch()}>Retry</Button></CardContent></Card> : domains.data?.length ? domains.data.map((domain) => <DomainCard key={domain.id} domain={domain} host={host} serviceId={service.id} canManage={canManage} refresh={refresh} />) : <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center"><Globe className="size-7 text-muted-foreground" /><p>No custom domains yet.</p><p className="max-w-lg text-sm text-muted-foreground">Add a subdomain, point its CNAME to this service's hostname, then check DNS. Your default service URL stays available.</p></CardContent></Card>}
  </div>;
}

function DomainCard({ domain, host, serviceId, canManage, refresh }: { domain: CustomDomain; host: string; serviceId: string; canManage: boolean; refresh: () => unknown }) {
  const [removeOpen, setRemoveOpen] = useState(false);
  const check = useMutation({
    mutationFn: () => pb.send<CustomDomain>(`/api/services/${serviceId}/domains/${domain.id}/check`, { method: "POST" }),
    onSuccess: (result) => { refresh(); result.verified_at && !result.dns_failed_since ? toast.success("DNS verified. HTTPS readiness will update automatically.") : toast.error(result.last_error || "DNS isn't ready yet."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: () => pb.send(`/api/services/${serviceId}/domains/${domain.id}`, { method: "DELETE" }),
    onSuccess: () => { setRemoveOpen(false); refresh(); toast.success("Domain removed"); },
    onError: (error: Error) => toast.error(error.message),
  });
  const verification = useMutation({
    mutationFn: (method: CustomDomain["verification_method"]) => pb.send<CustomDomain>(`/api/services/${serviceId}/domains/${domain.id}/verification`, { method: "PUT", body: { method } }),
    onSuccess: () => { refresh(); toast.success("Verification method changed. Set the DNS record, then check DNS."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const redirect = useMutation({
    mutationFn: (enabled: boolean) => pb.send<CustomDomain>(`/api/services/${serviceId}/domains/${domain.id}/redirect`, { method: "PUT", body: { enabled } }),
    onSuccess: (result) => { refresh(); toast.success(result.redirect_default ? `${host} now redirects to ${domain.hostname}.` : `${host} serves the service again.`); },
    onError: (error: Error) => toast.error(error.message),
  });
  const txt = domain.verification_method === "txt";
  const txtName = `_angelcloud.${domain.hostname}`;
  const checkedAt = domain.last_checked_at ? Date.parse(domain.last_checked_at) : 0;
  const [coolingDown, setCoolingDown] = useState(Date.now() - checkedAt < 30_000);
  useEffect(() => {
    const remaining = checkedAt + 30_000 - Date.now();
    setCoolingDown(remaining > 0);
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setCoolingDown(false), remaining);
    return () => window.clearTimeout(timer);
  }, [checkedAt]);
  return <Card className="min-w-0">
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="min-w-0 break-all font-mono text-base">{domain.status === "ready" ? <a href={`https://${domain.hostname}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:underline">{domain.hostname}<ExternalLink className="size-4 shrink-0" /></a> : domain.hostname}</CardTitle>
        <span className="border px-2 py-1 text-xs" role="status">{labels[domain.status]}</span>
      </div>
      {domain.last_error && <CardDescription>{domain.last_error}</CardDescription>}
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4">
      <details open={domain.status !== "ready"}>
        <summary className="cursor-pointer text-sm font-medium">DNS instructions</summary>
        <dl className="mt-3 grid min-w-0 gap-3 rounded-md border p-4 text-sm sm:grid-cols-[5rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Type</dt><dd className="font-mono">CNAME</dd>
          <dt className="text-muted-foreground">Name</dt><dd className="break-all font-mono">{domain.hostname}</dd>
          <dt className="text-muted-foreground">Target</dt><dd className="flex min-w-0 items-center gap-2"><span className="min-w-0 break-all font-mono">{host || "Platform hostname unavailable"}</span><CopyButton value={host} label="CNAME target" /></dd>
        </dl>
        {txt && <dl className="mt-3 grid min-w-0 gap-3 rounded-md border p-4 text-sm sm:grid-cols-[5rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Type</dt><dd className="font-mono">TXT</dd>
          <dt className="text-muted-foreground">Name</dt><dd className="flex min-w-0 items-center gap-2"><span className="min-w-0 break-all font-mono">{txtName}</span><CopyButton value={txtName} label="TXT name" /></dd>
          <dt className="text-muted-foreground">Value</dt><dd className="flex min-w-0 items-center gap-2"><span className="min-w-0 break-all font-mono">{domain.verification_token}</span><CopyButton value={domain.verification_token} label="TXT value" /></dd>
        </dl>}
        <p className="mt-3 text-sm text-muted-foreground">{txt
          ? "Ownership is checked with the TXT record, so the CNAME may be proxied (for example by Cloudflare) once the domain is verified. Keep the TXT record in place: it is checked periodically."
          : "Use DNS-only mode with proxying and CNAME flattening disabled. To put a proxy such as Cloudflare in front, switch to TXT verification first."} Some DNS providers expect only the subdomain in the Name field. DNS changes can take time to propagate. New bindings expire after 7 days if never verified.</p>
        {canManage && <Button variant="link" className="mt-1 h-auto px-0" disabled={verification.isPending} onClick={() => verification.mutate(txt ? "cname" : "txt")}>{verification.isPending && <Loader2 className="animate-spin" />} {txt ? "Verify with CNAME instead" : "Verify with a TXT record instead"}</Button>}
      </details>
      {(domain.verified_at || domain.redirect_default) && host && <div className="flex min-w-0 items-start gap-3 rounded-md border p-4 text-sm">
        <Switch id={`redirect-${domain.id}`} checked={domain.redirect_default} disabled={!canManage || redirect.isPending} onCheckedChange={(enabled) => redirect.mutate(enabled)} />
        <div className="grid min-w-0 gap-1"><Label htmlFor={`redirect-${domain.id}`}>Redirect the service hostname to this domain</Label><p className="text-muted-foreground"><span className="break-all font-mono">{host}</span> answers with a permanent redirect (308) to <span className="break-all font-mono">https://{domain.hostname}</span>, keeping the path. Only one domain per service can be the redirect target. The redirect pauses while this domain isn't verified.</p></div>
      </div>}
      <DomainCertificate domain={domain} serviceId={serviceId} canManage={canManage} refresh={refresh} />
      {canManage && <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={check.isPending || coolingDown || !host} onClick={() => check.mutate()}>{check.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {coolingDown ? "Check again shortly" : "Check DNS"}</Button>
        <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
          <DialogTrigger asChild><Button variant="ghost"><Trash2 /> Remove</Button></DialogTrigger>
          <DialogContent><DialogHeader><DialogTitle>Remove custom domain?</DialogTitle><DialogDescription>Traffic for {domain.hostname} will stop reaching this service once the edge updates. Remove its DNS records from your DNS provider too.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setRemoveOpen(false)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending && <Loader2 className="animate-spin" />} Remove domain</Button></DialogFooter></DialogContent>
        </Dialog>
      </div>}
    </CardContent>
  </Card>;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  return <Button variant="ghost" size="icon" className="shrink-0" disabled={!value} aria-label={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(value); toast.success(`${label} copied`); } catch { toast.error(`Couldn't copy ${label}`); } }}><Copy /></Button>;
}

function DomainCertificate({ domain, serviceId, canManage, refresh }: { domain: CustomDomain; serviceId: string; canManage: boolean; refresh: () => unknown }) {
  const [open, setOpen] = useState(false);
  const [automaticOpen, setAutomaticOpen] = useState(false);
  const [certificate, setCertificate] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [privateCA, setPrivateCA] = useState(false);
  const url = `/api/services/${serviceId}/domains/${domain.id}/certificate`;
  const upload = useMutation({
    mutationFn: () => pb.send<CustomDomain>(url, { method: "PUT", body: { certificate, private_key: privateKey, allow_private_ca: privateCA } }),
    onSuccess: () => { setOpen(false); setCertificate(""); setPrivateKey(""); refresh(); toast.success("Certificate uploaded. HTTPS readiness will update automatically."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const automatic = useMutation({
    mutationFn: () => pb.send<CustomDomain>(url, { method: "DELETE" }),
    onSuccess: () => { setAutomaticOpen(false); refresh(); toast.success("Switched to automatic HTTPS."); },
    onError: (error: Error) => toast.error(error.message),
  });
  const uploaded = domain.certificate_mode === "uploaded";
  const readFile = (set: (value: string) => void) => async (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) set(await file.text()); };
  return <div className="grid min-w-0 gap-3 rounded-md border p-4 text-sm">
    <div className="flex items-center gap-2 font-medium"><ShieldCheck className="size-4" /> HTTPS: {uploaded ? "uploaded certificate" : "automatic certificate"}</div>
    {uploaded ? <dl className="grid min-w-0 gap-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">Trust</dt><dd>{domain.certificate_trust === "public" ? "Publicly trusted" : "Origin or private CA. Browsers won't trust it directly, so serve it behind a proxy that does (for example Cloudflare)."}</dd>
      <dt className="text-muted-foreground">Issuer</dt><dd className="break-all">{domain.certificate_issuer}</dd>
      <dt className="text-muted-foreground">Covers</dt><dd className="break-all font-mono">{domain.certificate_names?.join(", ")}</dd>
      <dt className="text-muted-foreground">Expires</dt><dd>{domain.certificate_expires_at ? new Date(domain.certificate_expires_at).toLocaleString() : "Unknown"}. Uploaded certificates are not renewed automatically.</dd>
    </dl> : <p className="text-muted-foreground">The edge obtains and renews a public certificate once DNS points directly to it.</p>}
    {canManage && <div className="flex flex-wrap gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button variant="outline"><Upload /> {uploaded ? "Replace certificate" : "Upload certificate"}</Button></DialogTrigger>
        <DialogContent className="sm:max-w-2xl">
          <form onSubmit={(event) => { event.preventDefault(); upload.mutate(); }} className="grid min-w-0 gap-4">
            <DialogHeader><DialogTitle>Upload certificate</DialogTitle><DialogDescription>For {domain.hostname}. Uploading a certificate doesn't verify ownership: the domain still needs its DNS check.</DialogDescription></DialogHeader>
            <div className="grid gap-2"><Label htmlFor={`cert-${domain.id}`}>Certificate chain (PEM)</Label><Input type="file" accept=".pem,.crt,.cer" onChange={readFile(setCertificate)} /><Textarea id={`cert-${domain.id}`} value={certificate} onChange={(event) => setCertificate(event.target.value)} placeholder="-----BEGIN CERTIFICATE-----" className="h-32 font-mono text-xs" spellCheck={false} required /><p className="text-xs text-muted-foreground">Domain certificate first, then its intermediates. An origin certificate can be uploaded on its own.</p></div>
            <div className="grid gap-2"><Label htmlFor={`key-${domain.id}`}>Private key (PEM, unencrypted)</Label><Input type="file" accept=".pem,.key" onChange={readFile(setPrivateKey)} /><Textarea id={`key-${domain.id}`} value={privateKey} onChange={(event) => setPrivateKey(event.target.value)} placeholder="-----BEGIN PRIVATE KEY-----" className="h-32 font-mono text-xs" spellCheck={false} autoComplete="off" required /><p className="text-xs text-muted-foreground">Stored encrypted and never shown again.</p></div>
            <div className="flex items-center gap-3"><Switch id={`private-ca-${domain.id}`} checked={privateCA} onCheckedChange={setPrivateCA} /><Label htmlFor={`private-ca-${domain.id}`}>Origin or private CA certificate, such as a Cloudflare Origin certificate</Label></div>
            <DialogFooter><Button type="submit" disabled={upload.isPending || !certificate.trim() || !privateKey.trim()}>{upload.isPending && <Loader2 className="animate-spin" />} Upload</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {uploaded && <Dialog open={automaticOpen} onOpenChange={setAutomaticOpen}>
        <DialogTrigger asChild><Button variant="ghost">Switch to automatic HTTPS</Button></DialogTrigger>
        <DialogContent><DialogHeader><DialogTitle>Switch to automatic HTTPS?</DialogTitle><DialogDescription>The uploaded certificate and key will be deleted. Automatic certificates need the CNAME to point directly to the edge, without a proxy.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setAutomaticOpen(false)}>Cancel</Button><Button disabled={automatic.isPending} onClick={() => automatic.mutate()}>{automatic.isPending && <Loader2 className="animate-spin" />} Switch</Button></DialogFooter></DialogContent>
      </Dialog>}
    </div>}
  </div>;
}
