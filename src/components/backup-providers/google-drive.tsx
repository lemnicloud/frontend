import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { pb, currentUser } from "@/lib/pb";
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
    <a className="w-fit text-sm underline" href={`/app/ns/${encodeURIComponent(namespaceSlug)}/settings/integrations`} target="_blank" rel="noopener noreferrer">Manage integrations (opens in a new tab)</a>
    <p className="text-xs text-muted-foreground">Each export is a full .tar.gz archive. Your Google Drive storage quota applies. Database files may require crash recovery.</p>
  </div>;
}

export function GoogleDriveIntegration({ namespace, canManage }: { namespace: string; canManage: boolean }) {
  const connections = useConnections(namespace);
  const [name, setName] = useState("My Google Drive");
  const [notice, setNotice] = useState("");
  const popup = useRef<Window | null>(null);
  const connect = useMutation({ mutationFn: () => pb.send<{ url: string }>(`/api/namespaces/${namespace}/backup-connections/google-drive`, { method: "POST", body: { name } }), onSuccess: ({ url }) => { if (popup.current) popup.current.location.href = url; }, onError: () => { popup.current?.close(); } });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup.current || event.data?.type !== "angelcloud-drive-connected" || event.data?.namespace !== namespace) return;
      void connections.refetch();
      setNotice("Google Drive connected. New connections use the Angelcloud  exports folder.");
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [namespace, connections.refetch]);
  const choices = connections.data?.items.filter((item) => item.provider === "google_drive") ?? [];
  const remove = useMutation({ mutationFn: (id: string) => pb.send(`/api/namespaces/${namespace}/backup-connections/${id}`, { method: "DELETE" }), onSuccess: () => { void connections.refetch(); setNotice("Disconnected. Existing Drive files are kept. An upload already running may finish."); } });
  return <section className="grid gap-5 border bg-card p-5" aria-labelledby="google-drive-heading">
    <div><h2 id="google-drive-heading" className="text-base font-medium">Google Drive</h2><p className="mt-1 text-sm text-muted-foreground">Connect accounts for scheduled volume exports. Credentials are encrypted and never shown.</p></div>
    {connections.isPending ? <p role="status" className="text-sm">Loading accounts…</p> : connections.isSuccess && !choices.length ? <p className="text-sm text-muted-foreground">No Google Drive accounts connected.</p> : null}
    {!!choices.length && <ul className="divide-y border">{choices.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span className="font-medium">{item.name}</span><div className="flex items-center gap-3"><a className="underline" href={`https://drive.google.com/drive/folders/${item.folder_id}`} target="_blank" rel="noreferrer">Open folder</a>{canManage && <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => { if (window.confirm(`Disconnect ${item.name}? Scheduled exports using this account will fail until you choose another connection. Existing files are kept.`)) remove.mutate(item.id); }}>Disconnect</Button>}</div></li>)}</ul>}
    {canManage && <div className="grid gap-3"><div className="grid max-w-sm gap-2"><Label htmlFor="drive-connection-name">New connection name</Label><Input id="drive-connection-name" maxLength={64} value={name} onChange={(event) => setName(event.target.value)} placeholder="My Google Drive" /></div><Button className="w-fit" type="button" variant="outline" disabled={!connections.data?.google_drive_available || !name.trim() || connect.isPending} onClick={() => { popup.current = window.open("about:blank", "angelcloud-google-drive", "width=640,height=760"); if (!popup.current) { setNotice("Allow popups to connect Google Drive."); return; } setNotice(""); connect.mutate(); }}>Connect Google Drive</Button></div>}
    <Button className="w-fit" type="button" variant="ghost" onClick={() => void connections.refetch()}>Refresh accounts</Button>
    {!canManage && <p className="text-sm text-muted-foreground">Only namespace owners, admins, and developers can manage integrations.</p>}
    {connections.data && !connections.data.google_drive_available && <p role="status" className="text-sm text-muted-foreground">Google Drive connections need to be enabled by the platform operator.</p>}
    {(connections.isError || connect.isError || remove.isError) && <p role="alert" className="text-sm text-destructive">{String((connections.error ?? connect.error ?? remove.error)?.message ?? "The connection could not be updated.")}</p>}
    {notice && <p role="status" className="whitespace-pre-wrap text-sm">{notice}</p>}
  </section>;
}

export function GoogleDriveCallback() {
  const [parameters] = useState(() => new URLSearchParams(window.location.search));
  const [message, setMessage] = useState("Connecting Google Drive…");
  const pending = useRef<Promise<{ namespace: string; connection: Connection }> | undefined>(undefined);
  useEffect(() => {
    const code = parameters.get("code"), state = parameters.get("state");
    window.history.replaceState(null, "", window.location.pathname);
    if (!currentUser() || !code || !state) { setMessage("Connection was not completed. Sign in to AngelCloud and connect Google Drive again."); return; }
    pending.current ??= pb.send("/api/backup-connections/google-drive/complete", { method: "POST", body: { code, state } });
    void pending.current.then((result) => {
      setMessage("Google Drive connected. You can close this window and refresh accounts in Settings → Integrations.");
      window.opener?.postMessage({ type: "angelcloud-drive-connected", namespace: result.namespace, connection: result.connection.id }, window.location.origin);
      if (window.opener) window.close();
    }).catch(() => setMessage("Google Drive could not be connected. Close this window and try connecting again."));
  }, [parameters]);
  return <main className="mx-auto max-w-lg p-8"><h1 className="mb-4 text-xl font-semibold">Google Drive backup</h1><p role="status">{message}</p></main>;
}
