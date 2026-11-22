import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
if (typeof window === "undefined")
  Object.assign(globalThis, {
    window: { location: { origin: "http://localhost" } },
  });
const { serviceOperationLink } = await import(
  "../src/components/operation-message"
);
const { ServiceOperations, PostInstallPage } = await import(
  "../src/components/service-operations"
);
const op = {
  type: "message",
  title: "Finish setting up Pocket ID",
  description: "Create your first account in Pocket ID.",
  post_install: true,
  link: { label: "Open Pocket ID setup", path: "/setup" },
  fields: {},
};
function render(page = false, host = true, available = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(["info"], { services_domain: host ? "apps.test" : "" });
  client.setQueryData(["operation-namespace", "ns-id"], { slug: "personal" });
  client.setQueryData(["service-operations", "svc", undefined], {
    descriptor: { protocol: 1, operations: { "setup.open": op } },
    runtime_version: "v1",
    descriptor_hash: "digest",
  });
  client.setQueryData(["service-operation-inspection", "svc", undefined, "v1", "digest"], {
    status: available ? "ready" : "starting",
    operations: { "setup.open": { available } },
  });
  const service = {
    id: "svc",
    name: "pocket-id",
    type: "web",
    namespace: "ns-id",
  } as any;
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      page
        ? createElement(PostInstallPage, { service, onFinish: () => {} })
        : createElement(ServiceOperations, { service }),
    ),
  );
}
describe("message operations", () => {
  test("resolves only same-origin HTTPS service paths", () => {
    expect(serviceOperationLink("pocket-id.personal.apps.test", "/setup")).toBe(
      "https://pocket-id.personal.apps.test/setup",
    );
    for (const path of [
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "/%2fevil.test",
      "/%5cevil.test",
      "/setup%0a",
      "/%ff",
      "/%zz",
    ]) {
      expect(serviceOperationLink("app.test", path)).toBeUndefined();
    }
    expect(serviceOperationLink("", "/setup")).toBeUndefined();
    expect(
      serviceOperationLink("app.test@evil.test", "/setup"),
    ).toBeUndefined();
  });
  test("Actions shows a link/message and no executable form", () => {
    const html = render();
    expect(html).toContain("Open Pocket ID setup");
    expect(html).toContain('href="https://pocket-id.personal.apps.test/setup"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("<form");
    expect(html).not.toContain('type="submit"');
    expect(html).not.toContain("Continue acknowledges");
  });
  test("post-install adds an acknowledgement button, not an RPC submission", () => {
    const html = render(true);
    expect(html).toContain("Step 2 of 3");
    expect(html).toContain("Continue acknowledges these instructions");
    expect(html).toContain(">Continue</button>");
    expect(html).toContain("Skip for now");
    expect(html).not.toContain("<form");
    expect(html).not.toContain('type="submit"');
  });
  test("missing addresses do not produce placeholder or external links", () => {
    const html = render(false, false);
    expect(html).toContain("public address is not available");
    expect(html).not.toContain('target="_blank"');
  });
  test("readiness gates opening setup", () => {
    expect(render(false, true, false)).not.toContain('target="_blank"');
  });
});
