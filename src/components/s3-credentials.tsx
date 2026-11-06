import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { usePlatformInfo } from "@/components/service-controls";
import { CopyText } from "@/components/service-domains";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { currentUser, pb, type MemberInfo } from "@/lib/pb";

interface StorageKey {
  id: string;
  name: string;
  access_key_id: string;
  created: string;
}

interface NewKey {
  name: string;
  access_key_id: string;
  secret: string;
}

/** Whether this user can manage a namespace's access keys, and whether S3 is offered at all. */
export function useS3Credentials(nsId?: string) {
  const info = usePlatformInfo();
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  return { domain: info.data?.storage_domain ?? "", canManage: role === "owner" || role === "admin" };
}

/** How to reach a namespace's buckets, and the access keys apps sign in with. */
export function S3Credentials({ nsId, slug }: { nsId: string; slug: string }) {
  const { domain, canManage } = useS3Credentials(nsId);
  const endpoint = `https://${slug}.${domain}`;
  const qc = useQueryClient();
  const keys = useQuery({
    queryKey: ["storage-keys", nsId],
    enabled: canManage,
    queryFn: () => pb.send<StorageKey[]>(`/api/namespaces/${nsId}/storage-keys`, {}),
  });
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<NewKey | null>(null);
  const [revoking, setRevoking] = useState<StorageKey | null>(null);
  const create = useMutation({
    mutationFn: () => pb.send<NewKey>(`/api/namespaces/${nsId}/storage-keys`, { method: "POST", body: { name: name.trim() } }),
    onSuccess: (row) => {
      setName("");
      setNaming(false);
      setCreated(row);
      void qc.invalidateQueries({ queryKey: ["storage-keys", nsId] });
    },
    onError: (e: { message?: string }) => toast.error(e.message || "The key couldn't be created."),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${nsId}/storage-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setRevoking(null);
      void qc.invalidateQueries({ queryKey: ["storage-keys", nsId] });
    },
    onError: (e: { message?: string }) => toast.error(e.message || "The key couldn't be revoked."),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) create.mutate();
  };

  return (
    <div className="border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5 text-sm">
        <dl className="min-w-0"><dt className="text-xs text-muted-foreground">Endpoint</dt><dd className="mt-2 break-all text-xs"><CopyText value={endpoint} label="S3 endpoint" /></dd></dl>
        {canManage && <Button size="sm" onClick={() => setNaming(true)}><Plus />Create key</Button>}
      </div>
      {!canManage ? (
        <p className="p-5 text-sm text-muted-foreground">Owners and admins of this namespace manage access keys.</p>
      ) : (
        <>
          {keys.isPending ? (
            <div className="p-5"><Skeleton className="h-12" /></div>
          ) : keys.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">Access keys couldn't be loaded.<Button variant="outline" size="sm" onClick={() => void keys.refetch()}>Retry</Button></div>
          ) : keys.data.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
              <div className="flex size-9 items-center justify-center border bg-muted/30"><KeyRound className="size-4 text-muted-foreground" /></div>
              <p className="text-sm font-medium">No access keys yet</p>
              <p className="max-w-sm text-xs text-muted-foreground">Create one for each app or person, so you can revoke one without disturbing the others.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {keys.data.map((key) => (
                <li key={key.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 transition-colors hover:bg-muted/30 sm:px-5">
                  <div className="flex size-9 shrink-0 items-center justify-center border bg-muted/30"><KeyRound className="size-4 text-muted-foreground" /></div>
                  <div className="min-w-40 flex-1">
                    <p className="truncate text-sm font-medium" title={key.name}>{key.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Created {timeAgo(key.created)}</p>
                  </div>
                  <div className="min-w-0 text-xs text-muted-foreground"><CopyText value={key.access_key_id} label={`access key of ${key.name}`} /></div>
                  <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={() => setRevoking(key)}><Trash2 />Revoke</Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <Dialog open={naming} onOpenChange={(open) => { setNaming(open); if (!open) setName(""); }}>
        <DialogContent>
          <form className="grid gap-4" onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Create an access key</DialogTitle>
              <DialogDescription>Name it after what will use it, so you know which one to revoke later.</DialogDescription>
            </DialogHeader>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={64} placeholder="Key description" aria-label="Key description" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setNaming(false); setName(""); }}>Cancel</Button>
              <Button type="submit" disabled={!name.trim() || create.isPending}>{create.isPending && <Loader2 className="animate-spin" />}Create key</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <NewKeyDialog created={created} endpoint={endpoint} onDone={() => setCreated(null)} />
      <Dialog open={!!revoking} onOpenChange={(open) => { if (!open) setRevoking(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke {revoking?.name}?</DialogTitle>
            <DialogDescription>Anything using this key loses access right away. This can't be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevoking(null)}>Cancel</Button>
            <Button variant="destructive" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>{revoke.isPending && <Loader2 className="animate-spin" />}Revoke key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The one time a secret is shown. Clicking outside doesn't close it, so it can't be lost by accident. */
function NewKeyDialog({ created, endpoint, onDone }: { created: NewKey | null; endpoint: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const env = created ? `AWS_ACCESS_KEY_ID=${created.access_key_id}\nAWS_SECRET_ACCESS_KEY=${created.secret}\nAWS_ENDPOINT_URL=${endpoint}\nAWS_REGION=auto` : "";
  const copyEnv = async () => {
    try {
      await navigator.clipboard.writeText(env);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the text instead.");
    }
  };
  return (
    <Dialog open={!!created} onOpenChange={(open) => { if (!open) onDone(); }}>
      <DialogContent className="sm:max-w-2xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{created?.name} is ready</DialogTitle>
          <DialogDescription>Paste these into your app's environment variables.</DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 border border-warning/50 bg-warning/10 p-3 text-xs">
          <ShieldAlert className="mt-px size-4 shrink-0 text-warning" />
          <span>Save the secret now. It won't be shown again, and if it's lost you'll need a new key.</span>
        </div>
        <div className="min-w-0 border bg-muted/30">
          <div className="flex items-center justify-between border-b py-1 pr-1 pl-3 text-xs text-muted-foreground">
            .env
            <Button type="button" variant="ghost" size="sm" onClick={() => void copyEnv()}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy all"}</Button>
          </div>
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-6">{env}</pre>
        </div>
        <DialogFooter><Button onClick={onDone}>I've saved it</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
