import { useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { currentUser, pb, type MemberInfo } from "@/lib/pb";
import { useNamespace } from "@/pages/Overview";
import { GoogleDriveIntegration } from "@/components/backup-providers/google-drive";
import { GitHubIntegration } from "@/components/github-integration";
import { NamespaceSettingsNav } from "@/components/namespace-settings-nav";
import { PageHeader, SectionLabel } from "@/components/console";
import { useScheduleRealtime, useScheduledJobs } from "@/lib/scheduled-jobs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function IntegrationsPage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/settings/integrations" });
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const members = useQuery({ queryKey: ["members", nsId], enabled: !!nsId, queryFn: () => pb.send<MemberInfo[]>(`/api/namespaces/${nsId}/members`, {}) });
  const me = currentUser();
  const role = me?.superadmin ? "owner" : members.data?.find((member) => member.handle === me?.handle)?.role;
  const canManage = !!role && role !== "viewer";
  const jobs = useScheduledJobs(nsId);
  useScheduleRealtime(nsId);
  return <div className="flex min-w-0 w-full flex-col gap-8 p-4 sm:p-6">
    <PageHeader title="Settings" description="Connect external accounts for this namespace." />
    <NamespaceSettingsNav ns={ns} active="integrations" />
    <div><SectionLabel as="h2">Integrations</SectionLabel><p className="mt-1 text-sm text-muted-foreground">Third-party services and accounts connected to this namespace.</p></div>
    {namespace.isError || members.isError ? <div role="alert" className="flex items-center justify-between gap-3 border p-4 text-sm">Integrations couldn’t be loaded.<Button variant="outline" onClick={() => { void namespace.refetch(); void members.refetch(); }}>Retry</Button></div> : !nsId || members.isPending ? <Skeleton className="h-44" /> : <div className="flex flex-col gap-4"><GitHubIntegration namespace={nsId} canManage={canManage} /><GoogleDriveIntegration key={nsId} namespace={nsId} namespaceSlug={ns} canManage={canManage} jobs={jobs.data} /></div>}
  </div>;
}
