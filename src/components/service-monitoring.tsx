import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { pb } from "@/lib/pb";

const renewAfter = 55 * 60_000;

export function ServiceMonitoring({ serviceId }: { serviceId: string }) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "light" ? "light" : "dark";
  const dashboard = useQuery({
    queryKey: ["monitoring-dashboard", serviceId, theme],
    queryFn: () => pb.send<{ url: string }>(`/api/monitoring/services/${encodeURIComponent(serviceId)}`, { query: { theme } }),
    staleTime: renewAfter,
    refetchInterval: renewAfter,
    // Keep the signed URL while the tab is closed, so reopening it within the
    // token's lifetime does not flash the loading state again.
    gcTime: renewAfter,
    retry: false,
  });

  if (dashboard.isError) {
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <p className="text-sm">Monitoring is unavailable.</p>
        <Button variant="outline" disabled={dashboard.isFetching} onClick={() => void dashboard.refetch()}>Retry</Button>
      </div>
    );
  }
  if (!dashboard.data) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4 p-4" role="status" aria-live="polite">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading monitoring…
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
        <Skeleton className="min-h-48 flex-1" />
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <iframe src={dashboard.data.url} title="Logs & Monitoring" allow="clipboard-write" className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
