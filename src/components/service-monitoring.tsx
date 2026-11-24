import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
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
    gcTime: 0,
    retry: false,
  });

  if (dashboard.isError) {
    return (
      <div className="flex items-center gap-3 p-4">
        <p>Monitoring is unavailable.</p>
        <Button variant="outline" disabled={dashboard.isFetching} onClick={() => void dashboard.refetch()}>Retry</Button>
      </div>
    );
  }
  if (!dashboard.data) return <p className="p-4">Loading monitoring…</p>;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <iframe src={dashboard.data.url} title="Logs & Monitoring" allow="clipboard-write" className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
