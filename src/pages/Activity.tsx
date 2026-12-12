import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { pb, type Service, type Volume } from "@/lib/pb";
import { timeAgo } from "@/lib/format";
import { PageHeader } from "@/components/console";
import { listFrame, listHeader } from "@/components/list";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { useAccount } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActivityEvent, ActivityPageResult } from "@/lib/pb";

const actionLabels: Record<string, string> = {
  "service.operation_requested": "Requested application operation",
  "deployment.requested": "Requested deployment", "environment.updated": "Updated environment variables",
  "service.branch_created": "Created branch service", "service.runtime_upgrade_requested": "Requested automatic runtime upgrade",
  "service.created": "Created service", "service.updated": "Updated service", "service.deleted": "Deleted service",
  "service.source_replaced": "Edited service source",
  "service.exec": "Ran a command", "service.shell": "Opened a shell", "service.build_cache_clear_requested": "Requested build cache reset", "service.repository_reset_requested": "Requested repository reset",
  "scheduled_job.dispatched": "Dispatched scheduled action", "scheduled_job.retention_requested": "Requested snapshot retention cleanup",
  "scheduled_job.run_requested": "Requested scheduled action", "scheduled_job.created": "Created schedule",
  "scheduled_job.updated": "Updated schedule", "scheduled_job.deleted": "Deleted schedule",
  "snapshot.requested": "Requested snapshot", "snapshot.deletion_requested": "Requested snapshot deletion", "snapshot.restore_requested": "Requested restore",
  "credits.redeemed": "Redeemed credits", "volume.deletion_requested": "Requested volume deletion",
  "file.create": "Created file", "file.write": "Updated file", "file.upload": "Uploaded file",
  "file.mkdir": "Created folder", "file.rename": "Renamed file", "file.move": "Moved file",
  "file.copy": "Copied file", "file.delete": "Deleted file", "file.upload_aborted": "Cancelled upload",
  "s3.object_written": "Wrote S3 object", "s3.object_copied": "Copied S3 object",
  "s3.object_deleted": "Deleted S3 object", "s3.objects_deleted": "Deleted S3 objects",
  "s3.upload_completed": "Completed S3 upload", "s3.upload_aborted": "Cancelled S3 upload",
};
export function actionLabel(action: string) {
  if (actionLabels[action]) return actionLabels[action];
  const [resource, verb] = action.split(".");
  return `${(verb ?? "changed").replaceAll("_", " ")} ${resource.replaceAll("_", " ")}`.replace(/^./, (c) => c.toUpperCase());
}
function Detail({ event }: { event: ActivityEvent }) {
  const details = Object.entries(event.details ?? {}).filter(([, value]) => value != null && (!Array.isArray(value) || value.length > 0));
  if (!details.length && !event.error_code) return null;
  return <details className="mt-1 text-xs text-muted-foreground"><summary className="w-fit cursor-pointer hover:text-foreground">Details</summary>
    <dl className="mt-2 grid min-w-0 gap-1 [overflow-wrap:anywhere]">{details.map(([key, value]) => <div key={key}><dt className="font-medium">{key.replaceAll("_", " ")}</dt><dd className="max-w-full whitespace-pre-wrap font-mono">{typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)}</dd></div>)}
      {event.error_code && <div><dt>Error</dt><dd>{event.error_code}</dd></div>}
    </dl></details>;
}

export function ActivityPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/activity" });
  const namespace = useNamespace(ns);
  const account = useAccount();
  const nsId = namespace.data?.id;
  const [action, setAction] = useState("all");
  const [source, setSource] = useState("all");
  const [result, setResult] = useState("all");
  const [resource, setResource] = useState("all");
  const [actor, setActor] = useState("");
  const [actorDraft, setActorDraft] = useState("");
  const activity = useInfiniteQuery({
    queryKey: ["namespace-activity", nsId, action, source, result, resource, actor], enabled: !!nsId,
    initialPageParam: "", refetchInterval: 10_000,
    queryFn: ({ pageParam }) => pb.send<ActivityPageResult>(`/api/namespaces/${nsId}/activity`, {
      method: "GET", query: { limit: 50, ...(pageParam ? { cursor: pageParam } : {}),
        ...(action !== "all" ? { action } : {}), ...(source !== "all" ? { source } : {}), ...(result !== "all" ? { result } : {}),
        ...(resource !== "all" ? { resource_type: resource } : {}), ...(actor ? { actor_id: actor } : {}) },
    }),
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  // Resolve current names only to establish whether a target still exists. Deleted
  // targets keep their captured label without a broken link.
  const targets = useQuery({ queryKey: ["activity-targets", nsId], enabled: !!nsId, staleTime: 15_000, refetchInterval: 30_000,
    queryFn: async () => {
      const filter = pb.filter("namespace = {:ns}", { ns: nsId });
      const [services, volumes, jobs] = await Promise.all([
        pb.collection("services").getFullList<Service>({ filter }), pb.collection("volumes").getFullList<Volume>({ filter }),
        pb.collection("scheduled_jobs").getFullList<{ id: string }>({ filter }),
      ]);
      return { services: new Map(services.map((s) => [s.id, s.name])), volumes: new Map(volumes.filter((v) => v.desired_state !== "deleted").map((v) => [v.id, v.name])), jobs: new Set(jobs.map((j) => j.id)) };
    },
  });
  const events = [...new Map((activity.data?.pages.flatMap((page) => page.items) ?? []).map((event) => [event.id, event])).values()].sort((a, b) => b.sequence - a.sequence);
  const when = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "long", ...(account?.timezone ? { timeZone: account.timezone } : {}) }).format(new Date(date.replace(" ", "T")));
  const target = (event: ActivityEvent) => {
    const label = event.resource_name || event.resource_id || "Namespace";
    const service = targets.data?.services.get(event.resource_id);
    const volume = targets.data?.volumes.get(event.resource_id);
    if (event.resource_type === "service" && service) return <Link to="/ns/$ns/services/$service" params={{ ns, service }} className="hover:underline">{label}</Link>;
    if (event.resource_type === "volume" && volume) return <Link to="/ns/$ns/storage/$volume/files" params={{ ns, volume }} search={{ path: "" }} className="hover:underline">{label}</Link>;
    if (event.resource_type === "scheduled_job" && targets.data?.jobs.has(event.resource_id)) return <Link to="/ns/$ns/cron/$job" params={{ ns, job: event.resource_id }} className="hover:underline">{label}</Link>;
    return label;
  };
  return <div className="flex w-full flex-col gap-6 p-4 sm:p-6">
    <PageHeader title="Activity" description={<>Changes and automatic actions in <span className="font-mono text-foreground">{ns}</span>. History is kept for 90 days.</>}>
      <Button variant="outline" disabled={activity.isFetching} onClick={() => { void activity.refetch(); void targets.refetch(); }}>Refresh</Button>
    </PageHeader>
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid min-w-48 gap-1.5"><Label>Action</Label><Select value={action} onValueChange={setAction}><SelectTrigger aria-label="Action"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All actions</SelectItem>{[...new Set([...Object.keys(actionLabels), ...events.map((event) => event.action), ...(action === "all" ? [] : [action])])].sort().map((key) => <SelectItem key={key} value={key}>{actionLabel(key)}</SelectItem>)}</SelectContent></Select></div>
      {([ ["Source", source, setSource, ["all", "api", "webhook", "s3", "runtime_upgrade", "schedule"]],
        ["Result", result, setResult, ["all", "succeeded", "accepted", "failed", "skipped", "pending", "unknown"]],
        ["Resource", resource, setResource, ["all", "service", "namespace", "member", "secret", "domain", "route", "webhook", "network", "volume", "snapshot", "scheduled_job"]] ] as const).map(([label, value, change, choices]) => <div key={label} className="grid min-w-36 gap-1.5"><Label>{label}</Label><Select value={value} onValueChange={change}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{choices.map((choice) => <SelectItem key={choice} value={choice}>{choice === "all" ? `All ${label.toLowerCase()}s` : choice.replaceAll("_", " ")}</SelectItem>)}</SelectContent></Select></div>)}
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); setActor(actorDraft.trim()); }}><div className="grid gap-1.5"><Label htmlFor="activity-actor">Actor ID</Label><Input id="activity-actor" value={actorDraft} onChange={(e) => setActorDraft(e.target.value)} placeholder="User, schedule, or key ID" /></div><Button type="submit" variant="outline">Filter</Button></form>
    </div>
    {(namespace.isError || activity.isError) && <div role="alert" className="border p-4 text-sm">Activity couldn’t be loaded. <Button variant="outline" size="sm" onClick={() => { void namespace.refetch(); void activity.refetch(); }}>Retry</Button></div>}
    {(namespace.isPending || activity.isPending) && !activity.data ? <Skeleton className="h-44" /> : <div className={listFrame}>
      {events.length ? <Table className="min-w-[48rem] table-fixed">
        <colgroup><col className="w-[16%]" /><col className="w-[20%]" /><col className="w-[36%]" /><col className="w-[16%]" /><col className="w-[12%]" /></colgroup>
        <TableHeader><TableRow className={cn(listHeader, "hover:bg-muted/30")}><TableHead>When</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Resource</TableHead><TableHead>Result</TableHead></TableRow></TableHeader>
        <TableBody className="[&_td]:align-top">{events.map((event) => <TableRow key={event.id}><TableCell className="whitespace-nowrap text-xs text-muted-foreground"><time dateTime={event.created.replace(" ", "T")} title={when(event.created)}>{timeAgo(event.created)}</time></TableCell>
          <TableCell className="whitespace-normal [overflow-wrap:anywhere]"><span title={`${event.actor_kind}: ${event.actor_id}`}>{event.actor_label || event.actor_kind}</span><div className="text-xs text-muted-foreground">{event.source.replaceAll("_", " ")}</div></TableCell>
          <TableCell className="whitespace-normal [overflow-wrap:anywhere]">{actionLabel(event.action)}<Detail event={event} /></TableCell><TableCell className="whitespace-normal font-mono text-xs [overflow-wrap:anywhere]">{target(event)}</TableCell>
          <TableCell className="whitespace-normal"><span className={cn("text-xs", event.result === "failed" ? "text-destructive" : ["unknown", "pending"].includes(event.result) ? "text-warning" : "text-muted-foreground")}>{event.result === "unknown" ? "Outcome unknown" : event.result.replace(/^./, (c) => c.toUpperCase())}</span></TableCell></TableRow>)}</TableBody></Table>
        : !activity.isError && <p className="p-8 text-center text-sm text-muted-foreground">Changes and automatic actions will appear here as they happen.</p>}
    </div>}
    {activity.hasNextPage && <Button variant="outline" disabled={activity.isFetchingNextPage} onClick={() => void activity.fetchNextPage()}>{activity.isFetchingNextPage ? "Loading…" : "Load more"}</Button>}
  </div>;
}
