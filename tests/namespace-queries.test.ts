import { expect, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { pb } = await import("../src/lib/pb");
const { namespaceServicesQuery, latestDeploymentsQuery } = await import("../src/hooks/use-namespace-services");
const { inspectionInterval } = await import("../src/components/service-operations");

test("namespace service queries share ordering and release expansions across pages", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const collection = pb.collection("services");
  const request = spyOn(collection, "getFullList").mockResolvedValue([{ id: "svc", expand: { release: { commit_sha: "abc" } } }] as any);
  try {
    const first = await client.fetchQuery(namespaceServicesQuery("ns"));
    const second = await client.fetchQuery(namespaceServicesQuery("ns"));
    expect(first).toBe(second);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toMatchObject({ sort: "name", expand: "release" });
    expect(latestDeploymentsQuery("ns", true).queryKey).not.toEqual(latestDeploymentsQuery("ns", false).queryKey);
  } finally { request.mockRestore(); client.clear(); }
});

test("inspection polls only while waiting, and refreshed state can resume polling", () => {
  expect(inspectionInterval()).toBe(5000);
  expect(inspectionInterval({ status: "starting", operations: {} })).toBe(5000);
  expect(inspectionInterval({ status: "ready", operations: {} })).toBe(false);
});
