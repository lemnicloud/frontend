import { QueryClient } from "@tanstack/react-query";
import type { BaseAuthStore } from "pocketbase";

export function retryQuery(failures: number, error: unknown) {
  if (failures > 0) return false;
  if (error && typeof error === "object") {
    if ("isAbort" in error && error.isAbort) return false;
    if ("name" in error && error.name === "AbortError") return false;
    if ("status" in error && typeof error.status === "number") {
      return error.status === 0 || error.status === 408 || error.status >= 500;
    }
  }
  return true;
}

// Most query keys identify resources, not the signed-in account. Clear both
// caches on identity changes, including sign-out from another browser tab.
export function createQueryClient(auth: BaseAuthStore) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: retryQuery } } });
  let user = auth.record?.id;
  auth.onChange((_, record) => {
    if (record?.id === user) return;
    user = record?.id;
    client.clear();
  });
  return client;
}
