import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitBranch, HardDrive, KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RepositoriesSection } from "@/pages/Repositories";
import { VolumesSection } from "@/pages/Volumes";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { usePlatformInfo } from "@/components/service-controls";
import { formatMemory } from "@/lib/format";
import { currentUser, pb, type MemberInfo } from "@/lib/pb";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function StoragePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/storage" });
  const namespace = useNamespace(ns);
  const usage = useNamespaceUsage(namespace.data?.id);
  return (
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-medium">Storage</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your source files and persistent data.</p>
      </div>
      {namespace.isError || usage.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">
          Storage usage couldn’t be loaded.
          <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void usage.refetch(); }}>Retry</Button>
        </div>
      ) : !usage.data ? (
        <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <StorageUsage label="Repository storage" icon={GitBranch} used={usage.data.used.repo_mb} limit={usage.data.limits.limit_repo_mb} description="Source files and Git checkouts" />
          <StorageUsage label="Volume capacity" icon={HardDrive} used={usage.data.used.storage_mb} limit={usage.data.limits.storage_mb} description={`${formatMemory(Math.ceil(usage.data.used.volume_used_bytes / 1048576))} of data stored · capacity reserved by volumes`} />
        </div>
      )}
      <RepositoriesSection ns={ns} />
      <StorageAccess ns={ns} />
      <VolumesSection ns={ns} />
    </div>
  );
}

interface StorageKey {
  id: string;
  name: string;
  access_key_id: string;
  created: string;
}

function StorageAccess({ ns }: { ns: string }) {
  const namespace = useNamespace(ns);
  const info = usePlatformInfo();
  const nsId = namespace.data?.id;
  const slug = namespace.data?.slug;
  const domain = info.data?.storage_domain ?? "";
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const role = members.data?.find((m) => m.handle === currentUser()?.handle)?.role;
  const admin = role === "owner" || role === "admin";
  const keys = useQuery({
    queryKey: ["storage-keys", nsId],
    enabled: !!nsId && admin,
    queryFn: () => pb.send<StorageKey[]>(`/api/namespaces/${nsId}/storage-keys`, {}),
  });
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<{ access: string; secret: string } | null>(null);
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: () => pb.send<{ access_key_id: string; secret: string }>(`/api/namespaces/${nsId}/storage-keys`, { method: "POST", body: { name } }),
    onSuccess: (row) => {
      setName("");
      setSecret({ access: row.access_key_id, secret: row.secret });
      void qc.invalidateQueries({ queryKey: ["storage-keys", nsId] });
    },
    onError: (e: { message?: string }) => toast.error(e.message || "Could not create the key."),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => pb.send(`/api/namespaces/${nsId}/storage-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["storage-keys", nsId] }),
    onError: (e: { message?: string }) => toast.error(e.message || "Could not revoke the key."),
  });
  const endpoint = domain && slug ? `https://${slug}.${domain}` : "";
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-medium"><KeyRound className="size-4 text-muted-foreground" />S3</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {endpoint ? <>Endpoint <span className="font-mono text-foreground">{endpoint}</span>. The bucket is the volume name.</> : "The S3 endpoint is not configured."}
        </p>
      </div>
      {admin && (
        <div className="flex flex-col gap-3 border p-4">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate(); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name" aria-label="Key name" className="max-w-xs" />
            <Button type="submit" size="sm" disabled={!name.trim() || create.isPending}>Create key</Button>
          </form>
          {keys.isSuccess && keys.data.length > 0 && (
            <ul className="divide-y border">
              {keys.data.map((key) => (
                <li key={key.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0"><span className="font-medium">{key.name}</span> <span className="font-mono text-xs text-muted-foreground">{key.access_key_id}</span></span>
                  <Button variant="ghost" size="icon" aria-label={`Revoke ${key.name}`} onClick={() => revoke.mutate(key.id)}><Trash2 className="size-4" /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Dialog open={!!secret} onOpenChange={(open) => { if (!open) setSecret(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy the secret</DialogTitle>
            <DialogDescription>This is the only time the secret is shown.</DialogDescription>
          </DialogHeader>
          {secret && (
            <div className="space-y-2 font-mono text-xs">
              <p className="break-all">{secret.access}</p>
              <p className="break-all">{secret.secret}</p>
            </div>
          )}
          <DialogFooter><Button onClick={() => setSecret(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function StorageUsage({ label, icon: Icon, used, limit, description }: { label: string; icon: typeof HardDrive; used: number; limit?: number; description: string }) {
  const over = limit !== undefined && used > limit;
  const share = limit ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
  return (
    <div className="flex flex-col gap-4 border bg-card p-5">
      <div className="flex items-center gap-2 text-sm font-medium"><Icon className="size-4 text-muted-foreground" />{label}</div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div><span className={cn("font-mono text-2xl tracking-tight", over && "text-destructive")}>{formatMemory(used)}</span><span className="ml-2 text-xs text-muted-foreground">{limit === undefined ? "used · no limit" : `of ${formatMemory(limit)}`}</span></div>
        {limit !== undefined && <span className={cn("text-xs text-muted-foreground", over && "text-destructive")}>{over ? `${formatMemory(used - limit)} over capacity` : `${formatMemory(limit - used)} available`}</span>}
      </div>
      {limit !== undefined && <div className="h-1 bg-muted" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(1, limit)} aria-valuenow={Math.min(used, Math.max(1, limit))} aria-valuetext={`${formatMemory(used)} of ${formatMemory(limit)}`}><div className={cn("h-full bg-primary", over && "bg-destructive")} style={{ width: `${share * 100}%` }} /></div>}
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}
