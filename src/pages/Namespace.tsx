import { useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GitCommitHorizontal, Loader2, Search, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { currentUser, pb, type Deployment, type Member, type MemberInfo, type Namespace, type Service } from "@/lib/pb";
import { Mark, namespacePicture, PicturePicker, useAccount } from "@/components/mark";
import { formatCpu, formatMemory, shortSha, timeAgo } from "@/lib/format";
import { creditTone, formatRunway, runwayLabel, useCredits } from "@/components/credits";
import { EmptyPanel, Money, PageHeader, SectionLabel, Unavailable } from "@/components/console";
import { CopyText } from "@/components/service-domains";
import { listFrame, listHeader } from "@/components/list";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useVolumes } from "@/pages/Volumes";
import { DeploymentState } from "@/components/status";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Every deployment in the namespace, newest first. */
type ActivityItem = Deployment & { expand?: { service?: Service } };

function sameFailedRetry(a: ActivityItem, b: ActivityItem) {
  return (
    a.status === "failed" &&
    b.status === "failed" &&
    a.service === b.service &&
    a.kind === b.kind &&
    (a.expand?.release?.commit_sha ?? "") === (b.expand?.release?.commit_sha ?? "")
  );
}

function groupActivity(items: ActivityItem[]) {
  const groups: ActivityItem[][] = [];
  for (const item of items) {
    const prev = groups.at(-1);
    if (prev && sameFailedRetry(prev[0], item)) prev.push(item);
    else groups.push([item]);
  }
  return groups;
}

export function ActivityPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/activity" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const deployments = useQuery({
    queryKey: ["activity", nsId],
    enabled: !!nsId,
    refetchInterval: 3000,
    queryFn: () =>
      pb.collection("deployments").getList<ActivityItem>(1, 50, {
        filter: pb.filter("namespace = {:n}", { n: nsId }),
        sort: "-created",
        expand: "release,service",
      }),
  });
  const groups = groupActivity(deployments.data?.items ?? []);
  return (
    <div className="flex w-full flex-col gap-6 p-6">
      <PageHeader title="Activity" description={<>Deploys and environment changes across every service in <span className="font-mono text-foreground">{ns}</span>.</>} />
      {namespace.isError || deployments.isError ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Activity couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void deployments.refetch(); }}>Retry</Button></div>
      ) : !nsId || deployments.isPending ? (
        <Skeleton className="h-44" />
      ) : (
        <div className={listFrame}>
          {groups.length ? (
            <Table>
              <TableHeader>
                <TableRow className={cn(listHeader, "hover:bg-muted/30 [&>th]:h-auto [&>th]:py-3 [&>th]:font-normal [&>th]:text-muted-foreground")}>
                  <TableHead className="pl-5">Service</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead className="pr-5 text-right">When</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((group) => {
                  const d = group[0];
                  const sha = shortSha(d.expand?.release?.commit_sha);
                  const change = d.kind === "env_change" ? "environment" : d.expand?.release?.ref;
                  return (
                    <TableRow key={d.id} className="hover:bg-muted/20">
                      <TableCell className="py-3 pl-5 font-mono">
                        {d.expand?.service ? (
                          <Link to="/ns/$ns/services/$service" params={{ ns, service: d.expand.service.name }} className="hover:underline">
                            {d.expand.service.name}
                          </Link>
                        ) : (
                          <Unavailable />
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                          <DeploymentState deployment={d} />
                          {group.length > 1 && <span className="text-xs text-muted-foreground">{group.length} attempts</span>}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex min-w-0 items-center gap-2 text-sm">
                          <GitCommitHorizontal className="size-4 shrink-0 text-muted-foreground" />
                          {sha ? <span className="font-mono">{sha}</span> : <Unavailable />}
                          {change ? <span className="text-muted-foreground">{change}</span> : !sha ? null : <Unavailable />}
                        </span>
                      </TableCell>
                      <TableCell className="pr-5 text-right text-sm text-muted-foreground">{timeAgo(d.created)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">Nothing has happened here yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function MembersPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/members" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const me = currentUser();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const members = useQuery({
    queryKey: ["members", nsId],
    enabled: !!nsId,
    queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}),
  });
  const myRole = members.data?.find((m) => m.handle === me?.handle)?.role;
  const canManage = namespace.data?.kind === "shared" && (myRole === "owner" || myRole === "admin");
  const ownerCount = members.data?.filter((m) => m.role === "owner").length ?? 0;
  if (namespace.data?.kind === "personal") {
    return (
      <div className="flex w-full flex-col gap-6 p-4 sm:p-6">
        <PageHeader title="Members" description={<>The people with access to <span className="font-mono text-foreground">{ns}</span> and its services.</>} />
        <EmptyPanel
          icon={Users}
          title="Members aren’t used on personal accounts"
          description={<>This personal namespace stays yours alone. Invite people by creating a shared namespace. <Link to="/ns/$ns" params={{ ns }} className="text-foreground underline-offset-4 hover:underline">Back to Services</Link></>}
        />
      </div>
    );
  }
  const list = (members.data ?? []).filter((m) => (roleFilter === "all" || m.role === roleFilter) && `${m.name} ${m.handle}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader title="Members" description={<>The people with access to <span className="font-mono text-foreground">{ns}</span> and its services.</>} />
        {canManage && <Button onClick={() => setAdding(true)}><UserPlus />Add member</Button>}
      </div>
      {namespace.isError || members.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Members couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void members.refetch(); }}>Retry</Button></div> : !nsId || members.isLoading ? <Skeleton className="h-44" /> : <>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-48 flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-2 size-4 text-muted-foreground" /><Input aria-label="Search members" placeholder="Search name or handle…" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          <Select value={roleFilter} onValueChange={setRoleFilter}><SelectTrigger className="w-36" aria-label="Filter by role"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All roles</SelectItem>{memberRoles.map((role) => <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>)}</SelectContent></Select>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground sm:ml-auto"><Users className="size-3.5" />{members.data?.length ?? 0} members · {ownerCount} {ownerCount === 1 ? "owner" : "owners"}</span>
        </div>
        <div className="min-w-0 border bg-card">
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_12rem] gap-5 border-b bg-muted/30 px-5 py-3 text-xs text-muted-foreground md:grid"><span>Member</span><span>Access</span><span className="text-right">Role & actions</span></div>
          <ul className="divide-y">{list.map((m) => <li key={m.id} className="grid items-center gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_12rem] md:gap-5 md:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar className="size-11 rounded-none after:rounded-none"><AvatarImage src={m.avatar_url || undefined} alt={`${m.name.trim() || m.handle}'s profile picture`} className="rounded-none" /><AvatarFallback className="rounded-none bg-primary/10 font-mono text-sm text-primary">{(m.name.trim() || m.handle || "?").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-medium">{m.name.trim() || m.handle}</span>{m.handle === me?.handle && <span className="border px-1.5 py-0.5 text-[10px] text-muted-foreground">You</span>}</div><p className="mt-1 truncate font-mono text-xs text-muted-foreground">@{m.handle}</p></div>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">{roleDescriptions[m.role]}{m.role === "owner" && ownerCount === 1 && <span className="mt-1 block text-foreground">Last owner · ownership must be retained</span>}</p>
            <div className="flex items-center justify-end gap-2"><MemberRole member={m} myRole={myRole} lastOwner={m.role === "owner" && ownerCount === 1} /><RemoveMember member={m} myRole={myRole} lastOwner={m.role === "owner" && ownerCount === 1} /></div>
          </li>)}</ul>
          {!list.length && <div className="px-5 py-10 text-center text-sm text-muted-foreground">{query || roleFilter !== "all" ? "No matching members. Try another search or role." : "No members found."}</div>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{memberRoles.map((role) => <div key={role} className="border-l-2 border-primary/20 pl-4"><h2 className="text-xs font-medium capitalize">{role}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{roleDescriptions[role]}</p></div>)}</div>
      </>}
      {nsId && <AddMember namespaceID={nsId} canAddOwner={myRole === "owner"} open={adding} onOpenChange={setAdding} />}
    </div>
  );
}

const roleDescriptions: Record<Member["role"], string> = {
  owner: "Full control, including ownership and namespace deletion.",
  admin: "Manage members, domains, and namespace resources.",
  developer: "Deploy and configure services.",
  viewer: "View services and resources without making changes.",
};

const memberRoles: Member["role"][] = ["owner", "admin", "developer", "viewer"];

function MemberRole({ member, myRole, lastOwner }: { member: MemberInfo; myRole?: Member["role"]; lastOwner: boolean }) {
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
      <SelectTrigger size="sm" className="ml-auto capitalize" aria-label={`Role for ${member.name.trim() || member.handle}`}>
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

function RemoveMember({ member, myRole, lastOwner }: { member: MemberInfo; myRole?: Member["role"]; lastOwner: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const canRemove = (myRole === "owner" || (myRole === "admin" && member.role !== "owner")) && !lastOwner;
  const handle = member.handle;
  const label = member.name.trim() || `@${member.handle}`;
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
          <DialogTitle>Remove {label}?</DialogTitle>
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
    <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
      <div>
        <PageHeader title="Settings" description={<>Balance, details and limits for <span className="font-mono text-foreground">{ns}</span>.</>} />
      </div>
      <SettingsSection title="Billing" description="Your balance and estimated costs at current usage.">
        <BillingCard ns={ns} />
      </SettingsSection>
      <SettingsSection title="General" description="Your namespace identity and details.">
        {!n ? (
          namespace.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Namespace details couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void namespace.refetch()}>Retry</Button></div> : <Skeleton className="h-44" />
        ) : (
          <div className="border bg-card">
            <div className="flex flex-wrap items-center gap-4 border-b p-5">
              <Mark src={namespacePicture(n, me)} label={n.slug} className="size-12 text-sm" />
              <div className="min-w-0">
                <h3 className="break-words text-base font-medium">{n.display_name || n.slug}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{n.kind === "personal" ? <>Uses your account picture. <Link to="/account" className="text-foreground hover:underline">Edit profile</Link></> : n.kind === "shared" ? "Shared workspace identity" : "System namespace"}</p>
              </div>
              {canEditPicture && <div className="ml-auto"><NamespacePicture key={n.id} namespace={n} /></div>}
            </div>
            <dl className="grid gap-5 p-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0"><dt className="text-xs text-muted-foreground">Slug</dt><dd className="mt-2 break-all"><CopyText value={n.slug} label="slug" /></dd></div>
              <div><dt className="text-xs text-muted-foreground">Kind</dt><dd className="mt-2">{n.kind === "personal" ? "Personal" : n.kind === "shared" ? "Shared" : "System"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Created</dt><dd className="mt-2">{timeAgo(n.created)}</dd></div>
              <div className="min-w-0"><dt className="text-xs text-muted-foreground">Namespace ID</dt><dd className="mt-2 break-all text-xs"><CopyText value={n.id} label="ID" /></dd></div>
            </dl>
          </div>
        )}
      </SettingsSection>
      <SettingsSection title="Resource limits" description="Current usage against the limits set by your operator.">
        <LimitsCard nsId={n?.id} />
      </SettingsSection>
      {n && <DeleteNamespace namespace={n} />}
    </div>
  );
}

/** Picture for a shared namespace. Owners and admins can change it. */
function NamespacePicture({ namespace }: { namespace: Namespace }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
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
    onSuccess: (updated) => {
      qc.setQueryData(["namespace", namespace.slug], updated);
      setFile(null);
      setRemoved(false);
      qc.invalidateQueries({ queryKey: ["namespaces"] });
      setOpen(false);
      toast.success("Picture saved");
    },
    onError: (e: any) => toast.error(e?.response?.data?.avatar?.message ?? e?.response?.message ?? e.message),
  });
  function changeOpen(next: boolean) {
    if (save.isPending) return;
    setOpen(next);
    if (!next) {
      setFile(null);
      setRemoved(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm">Change picture</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change workspace picture</DialogTitle>
          <DialogDescription>Shown in the sidebar and namespace switcher. Use an image up to 5 MB.</DialogDescription>
        </DialogHeader>
        <PicturePicker
          src={namespace.avatar ? pb.files.getURL(namespace, namespace.avatar) : ""}
          label={namespace.slug}
          file={file}
          removed={removed}
          disabled={save.isPending}
          className="size-16 text-lg"
          onPick={(picked) => { setFile(picked); setRemoved(false); }}
          onClear={() => { setFile(null); setRemoved(true); }}
        />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="button" disabled={save.isPending || (!file && !removed)} onClick={() => save.mutate()}>
            {save.isPending && <Loader2 className="animate-spin" />}
            Save picture
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A settings section with its heading above the content. */
function SettingsSection({ id, title, description, children }: { id?: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex min-w-0 scroll-mt-16 flex-col gap-4">
      <div>
        <SectionLabel as="h2">{title}</SectionLabel>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function BillingCard({ ns }: { ns: string }) {
  const c = useCredits(ns);
  const namespace = useNamespace(ns);
  const usage = useNamespaceUsage(namespace.data?.id);
  if (namespace.isError || usage.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Billing couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void usage.refetch(); }}>Retry</Button></div>;
  if (!c.loaded || !usage.data) return <Skeleton className="h-48" />;
  const runway = runwayLabel(c);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="border bg-card p-5">
          <SectionLabel>Available balance</SectionLabel>
          <p className={cn("mt-3 break-all tracking-tight", creditTone[c.state])}><Money amount={c.balance} className="text-3xl" /></p>
          <p className={cn("mt-3 text-xs text-muted-foreground", creditTone[c.state])}>{runway}</p>
        </div>
        <BillingRate label="Hourly cost" total={c.perHour} storage={c.storagePerHour} />
        <BillingRate label="Estimated monthly cost" total={c.perHour * 720} storage={c.storagePerHour * 720} />
      </div>
      {c.state !== "ok" && <p role="status" className={cn("border p-3 text-sm", c.state === "out" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning")}>
        {c.state === "out" ? "The balance is below zero." : `At this rate the balance runs out in ${formatRunway(c.hoursLeft)}.`} Ask your administrator to add to the balance.
      </p>}
      <p className="text-xs leading-relaxed text-muted-foreground">Costs include running cells and stored data. Stopped cells incur no compute charges; storage is still billed. Monthly estimates assume 30 days at current usage.</p>
    </div>
  );
}

function BillingRate({ label, total, storage }: { label: string; total: number; storage: number }) {
  return (
    <div className="min-w-0 border bg-card p-5">
      <SectionLabel>{label}</SectionLabel>
      <p className="mt-3 break-all tracking-tight"><Money amount={total} className="text-2xl" /></p>
      <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t pt-3 text-xs">
        <div><dt className="text-muted-foreground">Compute</dt><dd className="mt-1"><Money amount={total - storage} /></dd></div>
        <div><dt className="text-muted-foreground">Storage</dt><dd className="mt-1"><Money amount={storage} /></dd></div>
      </dl>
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
            <Link to="/ns/$ns/storage" params={{ ns: namespace.slug }} className="underline underline-offset-4">
              Storage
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
  if (usage.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Resource usage couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void usage.refetch()}>Retry</Button></div>;
  if (!u) return <Skeleton className="h-56" />;
  return (
    <div className="grid border bg-card sm:grid-cols-2 xl:grid-cols-3">
      <div className="min-w-0 border-b p-5 sm:border-r"><Meter label="CPU" used={u.cpu} limit={l?.cpu} format={formatCpu} /></div>
      <div className="min-w-0 border-b p-5 xl:border-r"><Meter label="Memory" used={u.memory_mb} limit={l?.memory_mb} format={formatMemory} /></div>
      <div className="min-w-0 border-b p-5 sm:border-r xl:border-r-0"><VolumeMeter reservedMB={u.storage_mb} usedBytes={u.volume_used_bytes} limitMB={l?.storage_mb} /></div>
      <div className="min-w-0 border-b p-5 sm:border-b-0 xl:border-r"><Meter label="Repository & build cache" used={u.repo_mb} limit={l?.limit_repo_mb} format={formatMemory} /></div>
      <div className="min-w-0 p-5 sm:border-r"><Meter label="Networks" used={u.networks} limit={l?.networks} format={(n) => String(n)} /></div>
    </div>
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
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">Volumes</span>
        <span className="font-mono text-xs text-muted-foreground">{label}</span>
      </div>
      {(limitMB !== undefined || reservedMB > 0) && (
        <div className="h-1.5 bg-muted" role="meter" aria-label="Volumes" aria-valuemin={0} aria-valuenow={Math.min(reservedMB, Math.max(1, limitMB ?? reservedMB))} aria-valuemax={Math.max(1, limitMB ?? reservedMB)} aria-valuetext={label}>
          <div className="relative h-full bg-primary/25" style={{ width: `${reserved * 100}%` }}>
            <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: reserved > 0 ? `${(usedOfLimit / reserved) * 100}%` : "0%" }} />
          </div>
        </div>
      )}
      {limitMB !== undefined && reservedMB >= limitMB && <p className={cn("text-xs", reservedMB > limitMB ? "text-destructive" : "text-warning")}>{reservedMB > limitMB ? "Over limit" : "Limit reached"}</p>}
    </div>
  );
}

function Meter({ label, used, limit, format }: { label: string; used: number; limit?: number; format: (n: number) => string }) {
  const share = limit ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {limit === undefined ? `${format(used)} · No limit` : `${format(used)} of ${format(limit)}`}
        </span>
      </div>
      {limit !== undefined && (
        <div className="h-1.5 bg-muted" role="meter" aria-label={label} aria-valuemin={0} aria-valuenow={Math.min(used, Math.max(1, limit))} aria-valuemax={Math.max(1, limit)} aria-valuetext={`${format(used)} of ${format(limit)}`}>
          <div className={cn("h-full", used > limit ? "bg-destructive" : share >= 0.9 ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} />
        </div>
      )}
      {limit !== undefined && used >= limit && <p className={cn("text-xs", used > limit ? "text-destructive" : "text-warning")}>{used > limit ? "Over limit" : "Limit reached"}</p>}
    </div>
  );
}
