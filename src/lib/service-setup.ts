import type { Service } from "@/lib/pb";

export type PendingServiceSetup = { service: Service; environment?: { vars: unknown[] } };

// Retrying finishes the existing service; resources are created only once.
export async function finishServiceSetup(setup: PendingServiceSetup, send: (path: string, options: { method: string; body: unknown }) => Promise<unknown>) {
  if (setup.environment) await send(`/api/services/${setup.service.id}/env`, { method: "PUT", body: setup.environment });
  await send(`/api/services/${setup.service.id}/deploy`, { method: "POST", body: {} });
  return setup.service;
}
