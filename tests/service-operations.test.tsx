import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
// The production API client reads its same-origin base at module initialization.
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { ServiceOperations, operationDefaults, prefillOperationValues } = await import("../src/components/service-operations");
const fields = { enabled: { type: "boolean" as const, label: "Enabled", required: true }, interval: { type: "integer" as const, label: "Interval", default: 120 }, password: { type: "password" as const, label: "Password" }, title: { type: "text" as const, label: "Title", default: "Default title" } };
const setup = { title: "Create administrator", fields, post_install: true };
const manage = { title: "Change site settings", fields };
function render(postInstall: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["service-operations", "svc"], { descriptor: { protocol: 1, operations: { setup, settings: manage } }, descriptor_hash: "digest", runtime_version: "v2" });
  client.setQueryData(["service-operation-inspection", "svc", "digest"], { status: "ready", operations: { setup: { available: true }, settings: { available: true } } });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ServiceOperations, { service: { id: "svc" } as any, postInstall })));
}
describe("runtime operation forms", () => {
  test("Manage includes all operations, including post-install actions", () => { const html = render(false); expect(html).toContain("Create administrator"); expect(html).toContain("Change site settings"); });
  test("post-install filters without changing Manage", () => { const html = render(true); expect(html).toContain("Create administrator"); expect(html).not.toContain("Change site settings"); expect(render(false)).toContain("Change site settings"); });
  test("false defaults and passwords are handled explicitly", () => { expect(operationDefaults(setup)).toEqual({ enabled: false, interval: 120, title: "Default title" }); });
  test("prefill preserves zero, false and explicit null while falling back for absent keys", () => { expect(prefillOperationValues(setup, { interval: 0, enabled: false, title: null })).toEqual({ interval: 0, enabled: false, title: null }); expect(prefillOperationValues(setup, {})).toEqual(operationDefaults(setup)); });
});
