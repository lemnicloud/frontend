import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, KeyRound, Plus, Rocket, Settings2, ShieldAlert, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Account, type Namespace } from "@/lib/pb";
import { SectionLabel } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface APIKey {
  id: string;
  name: string;
  namespace: string;
  permission: "read" | "deploy" | "write" | "delete";
  preview?: string;
}

const permissions = [
  { value: "read", label: "Read", detail: "View services and deployments", icon: Eye },
  { value: "deploy", label: "Read + Write", detail: "View services and request deployments", icon: Rocket },
  { value: "write", label: "Manage resources", detail: "Create, update, and deploy resources in this namespace", icon: Settings2 },
  { value: "delete", label: "Manage and delete", detail: "Also delete resources in this namespace", icon: ShieldAlert },
] as const;

export function APIKeysSection({ user }: { user: Account }) {
  const qc = useQueryClient();
  const queryKey = ["account-api-keys", user.id];
  const [name, setName] = useState("");
  const [namespace, setNamespace] = useState("");
  const [permission, setPermission] = useState<APIKey["permission"]>("read");
  const [keyDialogOpen, setKeyDialogOpen] = useState(false);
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
  const canWrite = !!selectedNamespace && (user.superadmin || selectedNamespace.writers?.includes(user.id));
  const selectedPermission = canWrite ? permission : "read";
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
          Each key belongs to one namespace and follows your current access there.
        </p>
      </div>
      <Dialog open={keyDialogOpen} onOpenChange={(open) => {
        if (create.isPending) return;
        setKeyDialogOpen(open);
        if (!open) setNewKey("");
      }}>
        <Card className="gap-0 py-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
            <div className="flex items-center gap-2.5 font-medium">
              <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-card text-muted-foreground">
                <Terminal aria-hidden="true" className="size-4" />
              </span>
              CLI & automation
            </div>
            {user.approved && (
              <DialogTrigger asChild>
                <Button size="sm"><Plus /> New key</Button>
              </DialogTrigger>
            )}
          </div>
          {!user.approved && <p className="border-b px-4 py-3 text-muted-foreground">Your account must be approved to create or use API keys.</p>}
          {keys.isPending && <p className="px-4 py-5 text-muted-foreground">Loading API keys…</p>}
          {keys.isError && (
            <div className="flex flex-wrap items-center gap-2 px-4 py-4">
              Couldn’t load API keys. <Button size="sm" variant="outline" onClick={() => void keys.refetch()}>Retry</Button>
            </div>
          )}
          {keys.data?.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-7 text-center text-muted-foreground">
              <KeyRound aria-hidden="true" className="size-5" />
              <p>No API keys yet.</p>
            </div>
          )}
          {!!keys.data?.length && (
            <ul className="divide-y">
              {keys.data.map((key) => {
                const access = permissions.find(({ value }) => value === key.permission) ?? permissions[0];
                const AccessIcon = access.icon;
                return (
                  <li key={key.id} className="flex items-center gap-3 px-4 py-3.5">
                    <span className="hidden size-9 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground sm:grid">
                      <KeyRound aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="max-w-full truncate font-medium" title={key.name}>{key.name}</p>
                        <span className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground">
                          <AccessIcon aria-hidden="true" className="size-3" /> {access.label}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {namespaces.data?.find((item) => item.id === key.namespace)?.slug ?? key.namespace}
                      </p>
                      <code className="block w-fit max-w-full truncate rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground" title={`Key ID ${key.id}`}>
                        {key.preview ?? key.id}
                      </code>
                    </div>
                    <Button size="sm" variant="ghost" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={`Revoke ${key.name}`} title="Revoke key" onClick={() => setConfirmKey(key)}>
                      <Trash2 aria-hidden="true" /> <span className="hidden sm:inline">Revoke</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" showCloseButton={!create.isPending}>
          {newKey ? (
            <>
              <DialogHeader>
                <DialogTitle>Copy your API key</DialogTitle>
                <DialogDescription>This is your only chance to copy the full key. Save it as <code className="font-mono text-foreground">ANGELBASE_API_KEY</code> for abcli.</DialogDescription>
              </DialogHeader>
              <Input autoFocus aria-label="New API key" readOnly value={newKey} className="font-mono" onFocus={(event) => event.target.select()} />
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Done</Button></DialogClose>
                <Button onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(newKey);
                    toast.success("API key copied");
                  } catch {
                    toast.error("Couldn’t copy. Select the key and copy it manually.");
                  }
                }}><Copy /> Copy key</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Create API key</DialogTitle>
                <DialogDescription>Choose which namespace the key can access and what it can do.</DialogDescription>
              </DialogHeader>
              <form className="grid gap-4" onSubmit={(event) => {
                event.preventDefault();
                if (name.trim() && selectedNamespace && !create.isPending) create.mutate();
              }}>
                <div className="grid gap-1.5">
                  <Label htmlFor="api-key-name">Key name</Label>
                  <Input id="api-key-name" value={name} maxLength={64} required autoComplete="off" placeholder="e.g. GitHub Actions deploy" onChange={(event) => setName(event.target.value)} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="api-key-namespace">Namespace</Label>
                  <Select value={namespace} onValueChange={(id) => { setNamespace(id); setPermission("read"); }} disabled={!namespaces.data?.length}>
                    <SelectTrigger id="api-key-namespace" className="w-full"><SelectValue placeholder="Select a namespace" /></SelectTrigger>
                    <SelectContent>
                      {namespaces.data?.map((item) => <SelectItem key={item.id} value={item.id}>{item.slug}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {namespaces.isError && <p className="text-xs text-muted-foreground">Couldn’t load namespaces.</p>}
                </div>
                <fieldset>
                  <legend className="mb-1.5 font-medium">Permission</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {permissions.map(({ value, label, detail, icon: Icon }) => (
                      <label key={value} className="flex cursor-pointer items-start gap-2 rounded-md border p-3 has-checked:border-primary has-checked:bg-primary/5 has-disabled:cursor-not-allowed has-disabled:opacity-60">
                        <input type="radio" name="api-key-permission" value={value} checked={selectedPermission === value} disabled={value !== "read" && !canWrite} onChange={() => setPermission(value)} className="mt-0.5 shrink-0 accent-primary" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 font-medium"><Icon aria-hidden="true" className="size-3.5" /> {label}</span>
                          <span className="block text-xs text-muted-foreground">{detail}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {selectedNamespace && !canWrite && <p className="mt-1.5 text-xs text-muted-foreground">Deployment and resource management keys require write access to this namespace.</p>}
                </fieldset>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline" disabled={create.isPending}>Cancel</Button></DialogClose>
                  <Button type="submit" disabled={!name.trim() || !selectedNamespace || create.isPending}>
                    {create.isPending ? "Creating…" : "Create key"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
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
