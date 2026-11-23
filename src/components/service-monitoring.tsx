import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { pb } from "@/lib/pb";

/** The service's Grafana dashboard, in the console's theme. A hidden form posts the console's
    token into the frame. The monitoring host copies it to an HttpOnly cookie and redirects to the dashboard. */
export function ServiceMonitoring({ serviceId, url }: { serviceId: string; url: string }) {
  const form = useRef<HTMLFormElement>(null);
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "light" ? "light" : "dark";
  const frame = `monitoring-${serviceId}`;

  useEffect(() => form.current?.submit(), [serviceId, url, theme]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <form ref={form} method="post" action={`${url.replace(/\/+$/, "")}/angelcloud/${encodeURIComponent(serviceId)}`} target={frame} hidden>
        <input type="hidden" name="token" value={pb.authStore.token} />
        <input type="hidden" name="theme" value={theme} />
      </form>
      <iframe name={frame} title="Logs & Monitoring" allow="clipboard-write" className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
