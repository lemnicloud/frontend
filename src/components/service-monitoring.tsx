import { useEffect, useRef } from "react";
import { pb } from "@/lib/pb";

/** The service's Grafana dashboard. A hidden form posts the console's token into the frame.
    The monitoring host answers with a session cookie and a redirect to the dashboard. */
export function ServiceMonitoring({ serviceId, url }: { serviceId: string; url: string }) {
  const form = useRef<HTMLFormElement>(null);
  const frame = `monitoring-${serviceId}`;

  useEffect(() => form.current?.submit(), [serviceId, url]);

  return (
    <>
      <form ref={form} method="post" action={`${url.replace(/\/+$/, "")}/angelcloud/${encodeURIComponent(serviceId)}`} target={frame} hidden>
        <input type="hidden" name="token" value={pb.authStore.token} />
      </form>
      <iframe name={frame} title="Monitoring" className="h-[calc(100vh-16rem)] min-h-[32rem] w-full border" />
    </>
  );
}
