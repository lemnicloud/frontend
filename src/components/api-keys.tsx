import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { pb, type Account, type Namespace } from "@/lib/pb";
import { SectionLabel } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface APIKey {
  id: string;
  name: string;
  namespace: string;
  permission: "read" | "deploy";
  created: string;
}

export function APIKeysSection({ user }: { user: Account }) {
  const qc = useQueryClient();
  const queryKey = ["account-api-keys", user.id];
  const [name, setName] = useState("");
  const [namespace, setNamespace] = useState("");
  const [permission, setPermission] = useState<APIKey["permission"]>("read");
  const [newKey, setNewKey] = useState("");
  const [confirmKey, setConfirmKey] = useState<APIKey | null>(null);
  const keys = useQuery({
    queryKey,
    queryFn: ({ signal }) => pb.send<APIKey[]>("/api/account/keys", { signal }),
  });
  const namespaces = useQuery({
    queryKey: ["namespaces"],
    queryFn: () => pb.collection("namespaces").getFullList<Namespace>({ sort: "kind,slug" }),
  });
  const selectedNamespace = namespaces.data?.find((item) => item.id === namespace);
  const canDeploy = !!selectedNamespace && (user.superadmin || selectedNamespace.writers?.includes(user.id));
  const selectedPermission = canDeploy ? permission : "read";
  const create = useMutation({
    mutationFn: async () => {
      const { token } = await pb.send<APIKey & { token: string }>("/api/account/keys", {
        method: "POST",
        body: { name: name.trim(), namespace, permission: selectedPermission },
      });
      setNewKey(token);
    },
    onSuccess: () => {
      setName("");
      void qc.invalidateQueries({ queryKey });
    },
    onError: (error) => toast.error(error.message),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => pb.send(`/api/account/keys/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => {
      qc.setQueryData<APIKey[]>(queryKey, (items) => items?.filter((key) => key.id !== id));
      void qc.invalidateQueries({ queryKey });
      setConfirmKey(null);
      toast.success("API key revoked");
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <SectionLabel as="h2">API keys</SectionLabel>
        <p className="mt-1 text-sm text-muted-foreground">
          Use API keys with the CLI or your own scripts. Each key belongs to one namespace and follows your current access there.
        </p>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-4">
          {user.approved ? (
            <form className="flex flex-col gap-2" onSubmit={(event) => {
              event.preventDefault();
              if (name.trim() && selectedNamespace && !create.isPending) create.mutate();
            }}>
              <Label htmlFor="api-key-name">Key name</Label>
              <Input id="api-key-name" value={name} maxLength={64} required autoComplete="off" placeholder="e.g. CI deploy" onChange={(event) => setName(event.target.value)} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="api-key-namespace">Namespace</Label>
                  <Select value={namespace} onValueChange={(id) => { setNamespace(id); setPermission("read"); }} disabled={!namespaces.data?.length}>
                    <SelectTrigger id="api-key-namespace" className="w-full"><SelectValue placeholder="Select a namespace" /></SelectTrigger>
                    <SelectContent>
                      {namespaces.data?.map((item) => <SelectItem key={item.id} value={item.id}>{item.display_name || item.slug}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="api-key-permission">Permission</Label>
                  <Select value={selectedPermission} onValueChange={(value) => setPermission(value === "deploy" ? "deploy" : "read")}>
                    <SelectTrigger id="api-key-permission" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="read">Read</SelectItem>
                      <SelectItem value="deploy" disabled={!canDeploy}>Deploy (includes Read)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {namespaces.isError && <p className="text-sm text-muted-foreground">Couldn’t load namespaces.</p>}
              <Button type="submit" className="self-start" disabled={!name.trim() || !selectedNamespace || create.isPending}>Create key</Button>
            </form>
          ) : <p className="text-sm text-muted-foreground">Your account must be approved to create or use API keys.</p>}

          {keys.isPending && <p className="text-sm text-muted-foreground">Loading API keys…</p>}
          {keys.isError && <div className="flex flex-wrap items-center gap-2 text-sm">Couldn’t load API keys. <Button size="sm" variant="outline" onClick={() => void keys.refetch()}>Retry</Button></div>}
          {keys.data?.length === 0 && <p className="text-sm text-muted-foreground">No API keys yet.</p>}
          {!!keys.data?.length && (
            <ul className="divide-y">
              {keys.data.map((key) => (
                <li key={key.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium">{key.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {namespaces.data?.find((item) => item.id === key.namespace)?.slug ?? key.namespace} · {key.permission === "deploy" ? "Deploy" : "Read"}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{key.id}</p>
                  </div>
                  <Button size="sm" variant="outline" aria-label={`Revoke ${key.name}`} onClick={() => setConfirmKey(key)}>Revoke</Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Dialog open={!!newKey} onOpenChange={(open) => { if (!open) setNewKey(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy your API key</DialogTitle>
            <DialogDescription>Save this key now. It is shown only once.</DialogDescription>
          </DialogHeader>
          <Input aria-label="New API key" readOnly value={newKey} className="font-mono" onFocus={(event) => event.target.select()} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewKey("")}>Done</Button>
            <Button onClick={async () => {
              try {
                await navigator.clipboard.writeText(newKey);
                toast.success("API key copied");
              } catch {
                toast.error("Couldn’t copy. Select the key and copy it manually.");
              }
            }}>Copy key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!confirmKey} onOpenChange={(open) => { if (!open && !revoke.isPending) setConfirmKey(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke API key?</DialogTitle>
            <DialogDescription>“{confirmKey?.name}” will stop working immediately.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={revoke.isPending} onClick={() => setConfirmKey(null)}>Cancel</Button>
            <Button variant="destructive" disabled={!confirmKey || revoke.isPending} onClick={() => { if (confirmKey) revoke.mutate(confirmKey.id); }}>Revoke key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
