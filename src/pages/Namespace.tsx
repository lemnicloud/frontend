import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitCommitHorizontal, Loader2, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type Deployment, type Member, type Namespace, type Service } from "@/lib/pb";
import { Mark, namespacePicture, PicturePicker, useAccount } from "@/components/mark";
import { formatCpu, formatCreditsTrimmed, formatMemory, shortSha, timeAgo } from "@/lib/format";
import { CreditFigure, creditTone, formatRunway, useCredits } from "@/components/credits";
import { CopyText } from "@/components/service-domains";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useVolumes } from "@/pages/Volumes";
import { DeploymentState } from "@/components/status";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Every deployment in the namespace, newest first. */
export function ActivityPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/activity" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const deployments = useQuery({
    queryKey: ["activity", nsId],
    enabled: !!nsId,
    refetchInterval: 3000,
    queryFn: () =>
      pb.collection("deployments").getList<Deployment & { expand?: { service?: Service } }>(1, 50, {
        filter: pb.filter("namespace = {:n}", { n: nsId }),
        sort: "-created",
        expand: "release,service",
      }),
  });
  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl">Activity</h1>
        <p className="mt-1 text-muted-foreground">Deploys and environment changes across every service in {ns}.</p>
      </div>
      <Card className="gap-0 py-0">
        {deployments.data?.items.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-6">Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Change</TableHead>
                <TableHead className="pr-6 text-right">When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deployments.data.items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="pl-6 font-mono">
                    {d.expand?.service ? (
                      <Link to="/ns/$ns/services/$service" params={{ ns, service: d.expand.service.name }} className="hover:underline">
                        {d.expand.service.name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <DeploymentState deployment={d} />
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2 text-sm">
                      <GitCommitHorizontal className="size-4 text-muted-foreground" />
                      <span className="font-mono">{shortSha(d.expand?.release?.commit_sha) || "…"}</span>
                      <span className="text-muted-foreground">{d.kind === "env_change" ? "environment" : d.expand?.release?.ref}</span>
                    </span>
                  </TableCell>
                  <TableCell className="pr-6 text-right text-sm text-muted-foreground">{timeAgo(d.created)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <CardContent className="py-10 text-center text-muted-foreground">Nothing has happened here yet.</CardContent>
        )}
      </Card>
    </div>
  );
}

export function MembersPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/members" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const me = currentUser();
  const [adding, setAdding] = useState(false);
  const members = useQuery({
    queryKey: ["members", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("namespace_members").getFullList<Member>({ filter: pb.filter("namespace = {:n}", { n: nsId }), expand: "user", sort: "role" }),
  });
  const myRole = members.data?.find((m) => m.user === me?.id)?.role;
  const canManage = namespace.data?.kind === "shared" && (myRole === "owner" || myRole === "admin");
  const ownerCount = members.data?.filter((m) => m.role === "owner").length ?? 0;
  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl">Members</h1>
          <p className="mt-1 text-muted-foreground">
            {namespace.data?.kind === "personal" ? "Personal namespace can't have external members." : `Members of ${ns}.`}
          </p>
        </div>
        {canManage && (
          <Button size="lg" onClick={() => setAdding(true)}>
            <UserPlus /> Add member
          </Button>
        )}
      </div>
      <Card className="gap-0 py-0">
        <Table>
          <TableBody>
            {(members.data ?? []).map((m) => (
              <TableRow key={m.id}>
                <TableCell className="py-3 pl-6">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-8 rounded-none">
                      <AvatarFallback className="rounded-none font-mono text-xs">{(m.expand?.user?.handle ?? "?").slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-mono text-sm">@{m.expand?.user?.handle ?? m.user}</div>
                      <div className="text-xs text-muted-foreground">{m.expand?.user?.email}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="w-48 text-right">
                  <MemberRole member={m} myRole={myRole} lastOwner={m.role === "owner" && ownerCount === 1} />
                </TableCell>
                <TableCell className="w-12 pr-4 text-right">
                  <RemoveMember member={m} myRole={myRole} lastOwner={m.role === "owner" && ownerCount === 1} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {nsId && <AddMember namespaceID={nsId} canAddOwner={myRole === "owner"} open={adding} onOpenChange={setAdding} />}
    </div>
  );
}

const memberRoles: Member["role"][] = ["owner", "admin", "developer", "viewer"];

function MemberRole({ member, myRole, lastOwner }: { member: Member; myRole?: Member["role"]; lastOwner: boolean }) {
  const qc = useQueryClient();
  const canManage = myRole === "owner" || (myRole === "admin" && member.role !== "owner");
  const roles = myRole === "owner" ? memberRoles : memberRoles.filter((role) => role !== "owner");
  const change = useMutation({
    mutationFn: (role: Member["role"]) => pb.collection("namespace_members").update<Member>(member.id, { role }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      toast.success("Updated member role");
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  if (!canManage) return <span className="border px-2 py-0.5 text-xs capitalize">{member.role}</span>;
  return (
    <Select value={member.role} disabled={change.isPending} onValueChange={(role) => role !== member.role && change.mutate(role as Member["role"])}>
      <SelectTrigger size="sm" className="ml-auto capitalize" aria-label={`Role for ${member.expand?.user?.handle ?? member.user}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {roles.map((role) => (
          <SelectItem key={role} value={role} disabled={lastOwner && role !== "owner"} className="capitalize">
            {role}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RemoveMember({ member, myRole, lastOwner }: { member: Member; myRole?: Member["role"]; lastOwner: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const canRemove = (myRole === "owner" || (myRole === "admin" && member.role !== "owner")) && !lastOwner;
  const handle = member.expand?.user?.handle ?? member.user;
  const remove = useMutation({
    mutationFn: () => pb.collection("namespace_members").delete(member.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      toast.success(`Removed @${handle}`);
      setOpen(false);
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  if (!canRemove) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Remove @${handle}`}>
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove @{handle}?</DialogTitle>
          <DialogDescription>They will immediately lose access to this namespace and its services.</DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            Remove member
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddMember({ namespaceID, canAddOwner, open, onOpenChange }: { namespaceID: string; canAddOwner: boolean; open: boolean; onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const [handle, setHandle] = useState("");
  const [role, setRole] = useState<Member["role"]>("developer");
  const add = useMutation({
    mutationFn: () =>
      pb.send<Member>(`/api/namespaces/${namespaceID}/members`, {
        method: "POST",
        body: { handle: handle.trim(), role },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      toast.success(`Added @${handle.trim().replace(/^@/, "")}`);
      setHandle("");
      setRole("developer");
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  const roles = canAddOwner ? memberRoles : memberRoles.filter((value) => value !== "owner");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setHandle("");
          setRole("developer");
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a member</DialogTitle>
          <DialogDescription>They need an existing AngelCloud account. Enter their exact handle.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (handle.trim()) add.mutate();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="member-handle">Handle</Label>
            <Input id="member-handle" value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@username" autoComplete="off" autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="member-role">Role</Label>
            <Select value={role} onValueChange={(value) => setRole(value as Member["role"])}>
              <SelectTrigger id="member-role" className="w-full capitalize">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((value) => (
                  <SelectItem key={value} value={value} className="capitalize">
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Owners manage everything. Admins manage members and domains. Developers deploy services. Viewers have read-only access.
            </p>
          </div>
          <DialogFooter showCloseButton>
            <Button type="submit" disabled={!handle.trim() || add.isPending}>
              Add member
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/settings" });
  const namespace = useNamespace(ns);
  const n = namespace.data;
  const me = useAccount();
  const role = useQuery({
    queryKey: ["my-role", n?.id, me?.id],
    enabled: !!n && !!me,
    queryFn: () =>
      pb
        .collection("namespace_members")
        .getFirstListItem<Member>(pb.filter("namespace = {:n} && user = {:u}", { n: n!.id, u: me!.id }))
        .then((m) => m.role)
        .catch(() => null),
  });
  const canEditPicture = n?.kind === "shared" && (role.data === "owner" || role.data === "admin");
  return (
    <div className="flex w-full flex-col gap-10 p-6">
      <div>
        <h1 className="text-2xl">Settings</h1>
        <p className="mt-1 text-muted-foreground">Balance, details and limits for {ns}.</p>
      </div>
      <SettingsSection title="Billing" description="Charge for each running service, by the hour. A stopped service is not charged.">
        <BillingCard ns={ns} />
      </SettingsSection>
      <SettingsSection title="General" description="Name, slug, kind, picture, and creation time.">
        <Card>
          <CardContent>
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-8 gap-y-4 text-sm">
              {n && (
                <>
                  <dt className="text-muted-foreground">Picture</dt>
                  <dd>
                    {n.kind === "personal" ? (
                      <div className="flex items-center gap-3">
                        <Mark src={namespacePicture(n, me)} label={n.slug} className="size-10 text-sm" />
                        <span className="text-muted-foreground">
                          Account picture.{" "}
                          <Link to="/account" className="font-medium text-foreground underline-offset-4 hover:underline">
                            Edit on the profile page
                          </Link>
                        </span>
                      </div>
                    ) : canEditPicture ? (
                      <NamespacePicture namespace={n} />
                    ) : (
                      <Mark src={namespacePicture(n, me)} label={n.slug} className="size-10 text-sm" />
                    )}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Name</dt>
              <dd>{n?.display_name || n?.slug}</dd>
              <dt className="text-muted-foreground">Slug</dt>
              <dd>{n && <CopyText value={n.slug} label="slug" />}</dd>
              <dt className="text-muted-foreground">Kind</dt>
              <dd>{n && (n.kind === "personal" ? "Personal. One member, the owner." : n.kind === "shared" ? "Shared. Access is by membership." : "System. Platform resources.")}</dd>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{n && timeAgo(n.created)}</dd>
              <dt className="text-muted-foreground">ID</dt>
              <dd className="text-xs">{n && <CopyText value={n.id} label="ID" />}</dd>
            </dl>
          </CardContent>
        </Card>
      </SettingsSection>
      <SettingsSection title="Limits" description="Caps on CPU, memory, storage, repository space, and private networks. Set by an operator.">
        <LimitsCard nsId={n?.id} />
      </SettingsSection>
      {n && <DeleteNamespace namespace={n} />}
    </div>
  );
}

/** Picture for a shared namespace. Owners and admins can change it. */
function NamespacePicture({ namespace }: { namespace: Namespace }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [removed, setRemoved] = useState(false);
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {};
      if (file) body.avatar = file;
      else if (removed) body.avatar = null;
      else return Promise.resolve(namespace);
      return pb.collection("namespaces").update<Namespace>(namespace.id, body);
    },
    onSuccess: () => {
      setFile(null);
      setRemoved(false);
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      toast.success("Picture saved");
    },
    onError: (e: any) => toast.error(e?.response?.data?.avatar?.message ?? e?.response?.message ?? e.message),
  });
  return (
    <div className="flex flex-col items-start gap-3">
      <PicturePicker
        src={namespace.avatar ? pb.files.getURL(namespace, namespace.avatar) : ""}
        label={namespace.slug}
        file={file}
        removed={removed}
        disabled={save.isPending}
        className="size-10 text-sm"
        onPick={(picked) => {
          setFile(picked);
          setRemoved(false);
        }}
        onClear={() => {
          setFile(null);
          setRemoved(true);
        }}
      />
      <Button type="button" disabled={save.isPending || (!file && !removed)} onClick={() => save.mutate()}>
        {save.isPending && <Loader2 className="animate-spin" />}
        Save picture
      </Button>
    </div>
  );
}

/** A titled row of the settings page: the heading on the left, the card on the right. */
function SettingsSection({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="font-medium">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function BillingCard({ ns }: { ns: string }) {
  const c = useCredits(ns);
  return (
    <Card>
      <CardContent className="flex flex-col gap-6">
        <div>
          <div className="text-sm text-muted-foreground">Balance</div>
          <div className={cn("mt-1 flex items-baseline gap-2 font-mono text-4xl tabular-nums", creditTone[c.state])}>
            {c.loaded ? <CreditFigure stored={c.balance} /> : "…"}
          </div>
        </div>
        <dl className="grid gap-4 border-t pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Rate label="Per hour" total={c.perHour} storage={c.storagePerHour} />
          <Rate label="Per day" total={c.perHour * 24} storage={c.storagePerHour * 24} />
          <Rate label="Per month" total={c.perHour * 24 * 30} storage={c.storagePerHour * 24 * 30} />
          <div>
            <dt className="text-muted-foreground">Lasts</dt>
            <dd className={cn("mt-1", creditTone[c.state])}>{c.state === "out" ? "Below zero" : c.perHour > 0 ? formatRunway(c.hoursLeft) : "No charges right now"}</dd>
          </div>
        </dl>
        {c.state !== "ok" && (
          <p className={cn("border p-3 text-sm", c.state === "out" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning")}>
            {c.state === "out" ? "The balance is below zero." : `At this rate the balance runs out in ${formatRunway(c.hoursLeft)}.`} Ask your administrator to add to the balance.
          </p>
        )}
      </CardContent>
      <CardFooter className="border-t text-xs text-muted-foreground">
        Per hour is the running cells plus storage at its size now. Storage is the bytes used by volumes and repositories, added together and rounded up to the next MB. Per day is 24 hours and per month is 30 days.
      </CardFooter>
    </Card>
  );
}

/** "2 services and 1 volume" */
function money(n: number) {
  return `${n < 0 ? "-$" : "$"}${formatCreditsTrimmed(Math.abs(n))}`;
}

function Rate({ label, total, storage }: { label: string; total: number; storage: number }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-mono tabular-nums">{money(total)}</dd>
      <p className="mt-1 text-xs text-muted-foreground">
        Cells {money(total - storage)}
        <br />
        Storage {money(storage)}
      </p>
    </div>
  );
}

function counted(services: number, volumes: number) {
  const parts = [services && `${services} service${services === 1 ? "" : "s"}`, volumes && `${volumes} volume${volumes === 1 ? "" : "s"}`].filter(Boolean);
  return parts.join(" and ");
}

/** Deleting a shared namespace, for its owners. Its services and volumes have to go first. */
function DeleteNamespace({ namespace }: { namespace: Namespace }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = currentUser();
  const [confirm, setConfirm] = useState("");
  const role = useQuery({
    queryKey: ["my-role", namespace.id, me?.id],
    enabled: !!me,
    queryFn: () =>
      pb
        .collection("namespace_members")
        .getFirstListItem<Member>(pb.filter("namespace = {:n} && user = {:u}", { n: namespace.id, u: me!.id }))
        .then((m) => m.role)
        .catch(() => null),
  });
  const services = useQuery({
    queryKey: ["services", namespace.id],
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: namespace.id }), sort: "name" }),
  });
  const volumes = useVolumes(namespace.id);
  const remove = useMutation({
    mutationFn: () => pb.collection("namespaces").delete(namespace.id),
    onSuccess: () => {
      toast.success(`Deleted ${namespace.slug}`);
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      navigate({ to: "/" });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  if (namespace.kind !== "shared" || role.data !== "owner") return null;
  const left = counted(services.data?.length ?? 0, volumes.data?.length ?? 0);
  const loading = services.isLoading || volumes.isLoading;
  return (
    <SettingsSection title="Danger zone" description="Deletes the namespace. Cannot be undone.">
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle>Delete namespace</CardTitle>
          <CardDescription>Removes {namespace.slug}, its networks and everyone's access to it. Its services and volumes have to be deleted first.</CardDescription>
        </CardHeader>
        {left && (
          <CardContent className="text-sm">
            Still in this namespace: {left}.{" "}
            <Link to="/ns/$ns" params={{ ns: namespace.slug }} className="underline underline-offset-4">
              Services
            </Link>{" "}
            ·{" "}
            <Link to="/ns/$ns/volumes" params={{ ns: namespace.slug }} className="underline underline-offset-4">
              Volumes
            </Link>
          </CardContent>
        )}
        <CardFooter className="justify-end border-t border-destructive/20">
          <Dialog onOpenChange={() => setConfirm("")}>
            <DialogTrigger asChild>
              <Button variant="destructive" disabled={loading || !!left}>
                <Trash2 /> Delete
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete {namespace.slug}?</DialogTitle>
                <DialogDescription>
                  Type <span className="font-mono text-foreground">{namespace.slug}</span> to confirm.
                </DialogDescription>
              </DialogHeader>
              <Input className="font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus />
              <DialogFooter>
                <Button variant="destructive" disabled={confirm !== namespace.slug || remove.isPending} onClick={() => remove.mutate()}>
                  Delete namespace
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardFooter>
      </Card>
    </SettingsSection>
  );
}

function LimitsCard({ nsId }: { nsId?: string }) {
  const usage = useNamespaceUsage(nsId);
  const l = usage.data?.limits;
  const u = usage.data?.used;
  return (
    <Card>
      <CardContent className="grid gap-5 sm:grid-cols-2 sm:gap-x-8">
        <Meter label="CPU" used={u?.cpu ?? 0} limit={l?.cpu} format={formatCpu} />
        <Meter label="Memory" used={u?.memory_mb ?? 0} limit={l?.memory_mb} format={formatMemory} />
        <VolumeMeter reservedMB={u?.storage_mb ?? 0} usedBytes={u?.volume_used_bytes ?? 0} limitMB={l?.storage_mb} />
        <Meter label="Repository" used={u?.repo_mb ?? 0} limit={l?.limit_repo_mb} format={formatMemory} />
        <Meter label="Networks" used={u?.networks ?? 0} limit={l?.networks} format={(n) => String(n)} />
      </CardContent>
    </Card>
  );
}

function formatStored(bytes: number) {
  const mb = bytes / 1048576;
  if (mb >= 1024) return `${+(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${+mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
  if (bytes <= 0) return "0 MB";
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function VolumeMeter({ reservedMB, usedBytes, limitMB }: { reservedMB: number; usedBytes: number; limitMB?: number }) {
  const reserved = limitMB ? Math.min(1, reservedMB / limitMB) : reservedMB > 0 ? 1 : 0;
  const usedOfLimit = limitMB ? Math.min(reserved, usedBytes / (limitMB * 1048576)) : reservedMB > 0 ? Math.min(1, usedBytes / (reservedMB * 1048576)) : 0;
  const reservedLabel = limitMB === undefined ? `${formatMemory(reservedMB)} · No limit` : `${formatMemory(reservedMB)} of ${formatMemory(limitMB)}`;
  const label = `${formatStored(usedBytes)} used · ${reservedLabel}`;
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium">Volumes</span>
        <span className="font-mono text-xs text-muted-foreground">{label}</span>
      </div>
      {(limitMB !== undefined || reservedMB > 0) && (
        <div className="h-1.5 bg-muted" role="meter" aria-label="Volumes" aria-valuenow={reservedMB} aria-valuemax={limitMB ?? reservedMB}>
          <div className="relative h-full bg-primary/25" style={{ width: `${reserved * 100}%` }}>
            <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: reserved > 0 ? `${(usedOfLimit / reserved) * 100}%` : "0%" }} />
          </div>
        </div>
      )}
    </div>
  );
}

function Meter({ label, used, limit, format }: { label: string; used: number; limit?: number; format: (n: number) => string }) {
  const share = limit ? Math.min(1, used / limit) : 0;
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {limit === undefined ? `${format(used)} · No limit` : `${format(used)} of ${format(limit)}`}
        </span>
      </div>
      {limit !== undefined && (
        <div className="h-1.5 bg-muted" role="meter" aria-label={label} aria-valuenow={used} aria-valuemax={limit}>
          <div className={cn("h-full", used > limit ? "bg-destructive" : share >= 0.9 ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} />
        </div>
      )}
    </div>
  );
}
