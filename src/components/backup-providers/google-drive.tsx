import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { pb, currentUser } from "@/lib/pb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Connection = { id: string; name: string; provider: string; folder_id: string };
type Connections = { items: Connection[]; google_drive_available: boolean };

export function GoogleDriveDestination({ namespace, value, onChange }: { namespace: string; value: string; onChange: (id: string) => void }) {
  const connections = useQuery({ queryKey: ["backup-connections", namespace], queryFn: () => pb.send<Connections>(`/api/namespaces/${namespace}/backup-connections`, {}) });
  const [name, setName] = useState("My Google Drive");
  const [notice, setNotice] = useState("");
  const popup = useRef<Window | null>(null);
  const connect = useMutation({ mutationFn: () => pb.send<{ url: string }>(`/api/namespaces/${namespace}/backup-connections/google-drive`, { method: "POST", body: { name } }), onSuccess: ({ url }) => { if (popup.current) popup.current.location.href = url; }, onError: () => { popup.current?.close(); } });
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== popup.current || event.data?.type !== "angelcloud-drive-connected" || event.data?.namespace !== namespace) return;
      void connections.refetch();
      if (typeof event.data.connection === "string") onChange(event.data.connection);
      setNotice("Google Drive connected. Backups will be stored in the AngelCloud backups folder.");
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [namespace, onChange, connections.refetch]);
  const choices = connections.data?.items.filter((item) => item.provider === "google_drive") ?? [];
  const selected = choices.find((item) => item.id === value);
  const remove = useMutation({ mutationFn: () => pb.send(`/api/namespaces/${namespace}/backup-connections/${value}`, { method: "DELETE" }), onSuccess: () => { onChange(""); void connections.refetch(); setNotice("Disconnected. Existing Drive files are kept. An upload already running may finish."); } });
  return <div className="mt-5 grid gap-4 border-t pt-5">
    <div className="grid gap-2"><Label htmlFor="backup-connection">Google Drive account</Label><Select value={value} onValueChange={onChange}><SelectTrigger id="backup-connection"><SelectValue placeholder="Choose a connected account" /></SelectTrigger><SelectContent>{choices.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div>
    {value && !selected && connections.isSuccess && <p role="alert" className="text-sm text-destructive">This connection is unavailable. Connect an account and select it again.</p>}
    {selected && <div className="flex flex-wrap gap-3"><a className="text-sm underline" href={`https://drive.google.com/drive/folders/${selected.folder_id}`} target="_blank" rel="noreferrer">Open backup folder</a><Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => { if (window.confirm("Disconnect this Google Drive account? Scheduled backups using it will fail until you choose another connection. Existing files are kept.")) remove.mutate(); }}>Disconnect</Button></div>}
    <div className="grid gap-2"><Label htmlFor="drive-connection-name">New connection name</Label><Input id="drive-connection-name" maxLength={64} value={name} onChange={(event) => setName(event.target.value)} placeholder="My Google Drive" /></div>
    <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!connections.data?.google_drive_available || !name.trim() || connect.isPending} onClick={() => { popup.current = window.open("about:blank", "angelcloud-google-drive", "width=640,height=760"); if (!popup.current) { setNotice("Allow popups to connect Google Drive."); return; } setNotice(""); connect.mutate(); }}>Connect Google Drive</Button><Button type="button" variant="ghost" onClick={() => void connections.refetch()}>Refresh connections</Button></div>
    {connections.data && !connections.data.google_drive_available && <p role="status" className="text-sm text-muted-foreground">Google Drive connections need to be enabled by the platform operator.</p>}
    {(connections.isError || connect.isError || remove.isError) && <p role="alert" className="text-sm text-destructive">{String((connections.error ?? connect.error ?? remove.error)?.message ?? "The connection could not be updated.")}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    <p className="text-xs text-muted-foreground">Each backup is a full .tar.gz archive. Your Google Drive storage quota applies. Database files may require crash recovery.</p>
  </div>;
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
      setMessage("Google Drive connected. You can close this window and refresh connections in your schedule.");
      window.opener?.postMessage({ type: "angelcloud-drive-connected", namespace: result.namespace, connection: result.connection.id }, window.location.origin);
      if (window.opener) window.close();
    }).catch(() => setMessage("Google Drive could not be connected. Close this window and try connecting again."));
  }, [parameters]);
  return <main className="mx-auto max-w-lg p-8"><h1 className="mb-4 text-xl font-semibold">Google Drive backup</h1><p role="status">{message}</p></main>;
}
