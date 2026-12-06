import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarClock, ExternalLink, Loader2, MoreHorizontal, Plus, Unplug } from "lucide-react";
import { toast } from "sonner";
import { pb, currentUser } from "@/lib/pb";
import type { ScheduledJob } from "@/lib/scheduled-jobs";
import { ActionHint } from "@/components/console";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Connection = { id: string; name: string; provider: string; folder_id: string };
type Connections = { items: Connection[]; google_drive_available: boolean };

function useConnections(namespace: string) {
  return useQuery({ queryKey: ["backup-connections", namespace], queryFn: () => pb.send<Connections>(`/api/namespaces/${namespace}/backup-connections`, {}), refetchOnWindowFocus: "always" });
}

export function GoogleDriveDestination({ namespace, namespaceSlug, value, onChange }: { namespace: string; namespaceSlug: string; value: string; onChange: (id: string) => void }) {
  const connections = useConnections(namespace);
  const choices = connections.data?.items.filter((item) => item.provider === "google_drive") ?? [];
  return <div className="mt-5 grid gap-3 border-t pt-5">
    <div className="grid gap-2"><Label htmlFor="backup-connection">Google Drive account</Label><Select value={value} onValueChange={onChange}><SelectTrigger id="backup-connection"><SelectValue placeholder="Choose a connected account" /></SelectTrigger><SelectContent>{choices.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div>
    {value && !choices.some((item) => item.id === value) && connections.isSuccess && <p role="alert" className="text-sm text-destructive">This connection is unavailable. Choose another account or manage integrations.</p>}
    {connections.isSuccess && !choices.length && <p className="text-sm text-muted-foreground">Connect a Google Drive account in Settings → Integrations, then return here to select it.</p>}
    {connections.isError && <p role="alert" className="text-sm text-destructive">Accounts could not be loaded. <button type="button" className="underline" onClick={() => void connections.refetch()}>Retry</button></p>}
    <a className="w-fit text-sm underline" href={`/app/ns/${encodeURIComponent(namespaceSlug)}/settings/integrations`} target="_blank" rel="noopener noreferrer">Manage integrations</a>
  </div>;
}

/** The Google Drive mark, for the integration card. */
function DriveMark({ className }: { className?: string }) {
  return <svg viewBox="0 0 87.3 78" className={className} aria-hidden><path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" /><path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z" fill="#00ac47" /><path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" /><path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" /><path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" /><path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" /></svg>;
}

function folderUrl(item: Connection) {
  return `https://drive.google.com/drive/folders/${item.folder_id}`;
}

export function GoogleDriveIntegration({ namespace, namespaceSlug, canManage, jobs }: { namespace: string; namespaceSlug: string; canManage: boolean; jobs?: ScheduledJob[] }) {
  const connections = useConnections(namespace);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Connection | null>(null);
  const choices = connections.data?.items.filter((item) => item.provider === "google_drive") ?? [];
  const available = !!connections.data?.google_drive_available;
  const usedBy = (id: string) => (jobs ?? []).filter((job) => job.kind === "volume.export" && job.config.connection === id);
  const addHint = !canManage ? "Owners, admins, and developers can connect accounts." : connections.data && !available ? "Google Drive isn’t available on this platform yet." : undefined;
  const addButton = <Button type="button" size="sm" disabled={!canManage || !available} onClick={() => setAdding(true)}><Plus />Add account</Button>;
  return <section className="min-w-0 border bg-card" aria-labelledby="google-drive-heading">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="pixel-corners inline-flex size-9 shrink-0 items-center justify-center bg-muted" aria-hidden><DriveMark className="size-4.5" /></span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="google-drive-heading" className="text-sm font-medium">Google Drive</h2>
            {connections.isSuccess && (choices.length
              ? <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{choices.length} {choices.length === 1 ? "account" : "accounts"}</span>
              : <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{available ? "Not connected" : "Unavailable"}</span>)}
          </div>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">Send scheduled volume exports to a folder in your Drive. Credentials are encrypted and never shown.</p>
        </div>
      </div>
      {!!choices.length && <ActionHint hint={addHint}>{addButton}</ActionHint>}
    </div>
    {connections.isPending ? <div className="p-4"><Skeleton className="h-12" /></div>
      : connections.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">Accounts couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void connections.refetch()}>Retry</Button></div>
      : choices.length ? <div>
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] gap-4 border-b bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground sm:grid"><span>Account</span><span>Used by</span><span className="w-[8.5rem]" /></div>
        <ul className="divide-y">
          {choices.map((item) => {
            const used = usedBy(item.id);
            return <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 p-4 transition-colors hover:bg-muted/30 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5"><DriveMark className="size-3.5 shrink-0" /><span className="break-all text-sm font-medium">{item.name}</span></div>
              <div className="col-start-1 row-start-2 min-w-0 text-xs text-muted-foreground sm:col-auto sm:row-auto">
                {!jobs ? "—" : used.length ? <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1"><CalendarClock className="size-3.5 shrink-0" />{used.slice(0, 2).map((job, i) => <span key={job.id}><Link to="/ns/$ns/cron/$job" params={{ ns: namespaceSlug, job: job.id }} className="text-foreground underline-offset-4 hover:underline">{job.name}</Link>{i < Math.min(used.length, 2) - 1 ? "," : ""}</span>)}{used.length > 2 && <span>and {used.length - 2} more</span>}</span> : "No export schedules yet"}
              </div>
              <div className="col-start-2 row-span-2 row-start-1 flex items-center justify-end gap-1 sm:col-auto sm:row-auto sm:row-span-1">
                <Button variant="outline" size="sm" asChild><a href={folderUrl(item)} target="_blank" rel="noreferrer">Open folder<ExternalLink /></a></Button>
                {canManage && <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${item.name}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(item)}><Unplug />Disconnect</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>}
              </div>
            </li>;
          })}
        </ul>
      </div>
      : <div className="flex flex-col items-start gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-medium">No accounts connected</p><p className="mt-1 max-w-md text-sm text-muted-foreground">Connect an account, then choose it as the destination when you create a volume export schedule.</p></div>
        <ActionHint hint={addHint} className="items-start sm:items-end">{addButton}</ActionHint>
      </div>}
    {!!choices.length && <p className="border-t px-5 py-3 text-xs text-muted-foreground">Exports are saved to an Angelbase exports folder in each account. Disconnecting keeps the files already there.</p>}
    <AddDriveAccount namespace={namespace} open={adding} onOpenChange={setAdding} onConnected={() => void connections.refetch()} />
    <DisconnectDriveAccount namespace={namespace} connection={removing} schedules={removing ? usedBy(removing.id) : []} onClose={() => setRemoving(null)} onDone={() => void connections.refetch()} />
  </section>;
}

/** Names the account, then hands off to Google in a popup and waits for it to report back. */
function AddDriveAccount({ namespace, open, onOpenChange, onConnected }: { namespace: string; open: boolean; onOpenChange: (open: boolean) => void; onConnected: () => void }) {
  const [name, setName] = useState("");
  const [waiting, setWaiting] = useState(false);
  const popup = useRef<Window | null>(null);
  const connect = useMutation({
    mutationFn: () => pb.send<{ url: string }>(`/api/namespaces/${namespace}/backup-connections/google-drive`, { method: "POST", body: { name: name.trim() } }),
    onSuccess: ({ url }) => { if (popup.current) popup.current.location.href = url; },
    onError: () => { popup.current?.close(); setWaiting(false); },
  });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup.current || event.data?.type !== "angelcloud-drive-connected" || event.data?.namespace !== namespace) return;
      onConnected();
      setWaiting(false);
      setName("");
      onOpenChange(false);
      toast.success("Google Drive connected");
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [namespace, onConnected, onOpenChange]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => { if (popup.current?.closed) setWaiting(false); }, 500);
    return () => window.clearInterval(timer);
  }, [waiting]);
  function start() {
    popup.current = window.open("about:blank", "angelcloud-google-drive", "width=640,height=760");
    if (!popup.current) { toast.error("Allow pop-ups for this site to connect Google Drive."); return; }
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
        <DialogTitle className="flex items-center gap-2"><DriveMark className="size-4" />Add Google Drive account</DialogTitle>
        <DialogDescription>Name this connection so you can recognise it when choosing where exports go. Google opens in a new window to approve access.</DialogDescription>
      </DialogHeader>
      {waiting ? <div role="status" className="flex items-center gap-3 border bg-muted/30 p-4 text-sm"><Loader2 className="size-4 animate-spin text-muted-foreground" /><div><p className="font-medium">Waiting for Google</p><p className="mt-0.5 text-xs text-muted-foreground">Finish signing in from the window that opened. This updates on its own.</p></div></div>
        : <form id="drive-connection-form" className="grid gap-2" onSubmit={(event) => { event.preventDefault(); if (name.trim()) start(); }}>
          <Label htmlFor="drive-connection-name">Connection name</Label>
          <Input id="drive-connection-name" autoFocus maxLength={64} value={name} placeholder="Team Drive" onChange={(event) => setName(event.target.value)} />
        </form>}
      {connect.isError && <p role="alert" className="text-sm text-destructive">{connect.error.message || "Google Drive couldn’t be connected. Try again."}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => change(false)}>Cancel</Button>
        {waiting ? <Button type="button" variant="outline" onClick={() => popup.current?.focus()}>Show Google window</Button>
          : <Button type="submit" form="drive-connection-form" disabled={!name.trim() || connect.isPending}>Continue to Google<ExternalLink /></Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function DisconnectDriveAccount({ namespace, connection, schedules, onClose, onDone }: { namespace: string; connection: Connection | null; schedules: ScheduledJob[]; onClose: () => void; onDone: () => void }) {
  const remove = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${namespace}/backup-connections/${id}`, { method: "DELETE" }),
    onSuccess: () => { onDone(); onClose(); toast.success("Account disconnected"); },
  });
  return <Dialog open={!!connection} onOpenChange={(open) => { if (!open && !remove.isPending) { remove.reset(); onClose(); } }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Disconnect {connection?.name}?</DialogTitle>
        <DialogDescription>Files already in Drive are kept. An export that is running now may still finish.</DialogDescription>
      </DialogHeader>
      {schedules.length > 0 && <div className="border border-warning/40 p-3 text-sm">
        <p className="text-warning">{schedules.length === 1 ? "This schedule exports" : `These ${schedules.length} schedules export`} to this account and will fail until you choose another destination:</p>
        <ul className="mt-2 grid gap-1 text-xs">{schedules.map((job) => <li key={job.id} className="flex items-center gap-2"><CalendarClock className="size-3.5 text-muted-foreground" />{job.name}</li>)}</ul>
      </div>}
      {remove.isError && <p role="alert" className="text-sm text-destructive">{remove.error.message || "The account couldn’t be disconnected."}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={remove.isPending} onClick={onClose}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={remove.isPending} onClick={() => connection && remove.mutate(connection.id)}>{remove.isPending && <Loader2 className="animate-spin" />}Disconnect</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function GoogleDriveCallback() {
  const [parameters] = useState(() => new URLSearchParams(window.location.search));
  const [message, setMessage] = useState("Connecting Google Drive…");
  const pending = useRef<Promise<{ namespace: string; connection: Connection }> | undefined>(undefined);
  useEffect(() => {
    const code = parameters.get("code"), state = parameters.get("state");
    window.history.replaceState(null, "", window.location.pathname);
    if (!currentUser() || !code || !state) { setMessage("Connection was not completed. Sign in to Angelbase and connect Google Drive again."); return; }
    pending.current ??= pb.send("/api/backup-connections/google-drive/complete", { method: "POST", body: { code, state } });
    void pending.current.then((result) => {
      setMessage("Google Drive connected. You can close this window and refresh accounts in Settings → Integrations.");
      window.opener?.postMessage({ type: "angelcloud-drive-connected", namespace: result.namespace, connection: result.connection.id }, window.location.origin);
      if (window.opener) window.close();
    }).catch(() => setMessage("Google Drive could not be connected. Close this window and try connecting again."));
  }, [parameters]);
  return <main className="mx-auto max-w-lg p-8"><h1 className="mb-4 text-xl font-semibold">Google Drive backup</h1><p role="status">{message}</p></main>;
}
