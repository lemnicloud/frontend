import { Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { GitCommitHorizontal } from "lucide-react";
import { pb, type Deployment, type Member, type Service } from "@/lib/pb";
import { formatCpu, formatMemory, shortSha, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { DeploymentState } from "@/components/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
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
  const members = useQuery({
    queryKey: ["members", nsId],
    enabled: !!nsId,
    queryFn: () => pb.collection("namespace_members").getFullList<Member>({ filter: pb.filter("namespace = {:n}", { n: nsId }), expand: "user", sort: "role" }),
  });
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl">Members</h1>
        <p className="mt-1 text-muted-foreground">
          {namespace.data?.kind === "personal" ? "A personal namespace has exactly one member: you. Share services by moving them to a shared namespace." : `Who can use ${ns}, and how.`}
        </p>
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
                <TableCell className="pr-6 text-right">
                  <span className="border px-2 py-0.5 text-xs capitalize">{m.role}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/settings" });
  const namespace = useNamespace(ns);
  const n = namespace.data;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl">Settings</h1>
        <p className="mt-1 text-muted-foreground">General information about {ns}.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Namespace</CardTitle>
          <CardDescription>Every resource belongs to a namespace, never to a person.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-8 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Slug</dt>
            <dd className="font-mono">{n?.slug}</dd>
            <dt className="text-muted-foreground">Kind</dt>
            <dd className="capitalize">{n?.kind}</dd>
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono text-xs">{n?.id}</dd>
          </dl>
        </CardContent>
      </Card>
      <LimitsCard nsId={n?.id} />
    </div>
  );
}

function LimitsCard({ nsId }: { nsId?: string }) {
  const usage = useNamespaceUsage(nsId);
  const l = usage.data?.limits;
  const u = usage.data?.used;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Limits</CardTitle>
        <CardDescription>What this namespace's running services and volumes can use. Your administrator sets these.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <Meter label="CPU" used={u?.cpu ?? 0} limit={l?.cpu} format={formatCpu} />
        <Meter label="Memory" used={u?.memory_mb ?? 0} limit={l?.memory_mb} format={formatMemory} />
        <Meter label="Volumes" used={u?.storage_mb ?? 0} limit={l?.storage_mb} format={formatMemory} />
      </CardContent>
    </Card>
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
