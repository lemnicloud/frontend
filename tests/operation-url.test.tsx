import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { resolveOperationValues, valuesWithDefaults, type OperationField } from "../src/lib/operation-fields";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { ServiceOperations, PostInstallPage, prefillOperationValues, editableOperationValues } = await import("../src/components/service-operations");
const fields: Record<string, OperationField> = { site_url: { type: "url", label: "Public site address", required: true, default: "{url}" } };
const operation = { title: "Connect your site", post_install: true, read: true, fields };
const url = "https://blog.personal.apps.test";

function render({ page = false, saved, domain = "apps.test" }: { page?: boolean; saved?: string; domain?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["operation-namespace", "ns"], { slug: "personal" });
  client.setQueryData(["service-operations", "svc", undefined], { descriptor: { protocol: 1, operations: { "site.configure": operation } }, runtime_version: "v1", descriptor_hash: "digest" });
  client.setQueryData(["service-operation-inspection", "svc", undefined, "v1", "digest"], { status: "ready", operations: { "site.configure": { available: true } } });
  client.setQueryData(["service-operation-values", "svc", "site.configure", "v1", "digest"], { values: saved ? { site_url: saved } : {} });
  // A web service's record carries its full URL; without a region domain it's empty.
  const service = { id: "svc", name: "blog", type: "web", namespace: "ns", url: domain ? `https://blog.personal.${domain}` : "" } as any;
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, page ? createElement(PostInstallPage, { service, onFinish: () => {} }) : createElement(ServiceOperations, { service })));
}

describe("RPC service URL templates", () => {
  test("Actions and post-install prefill the full service HTTPS origin", () => {
    for (const page of [false, true]) {
      const html = render({ page });
      expect(html).toContain(`value="${url}"`);
      expect(html).not.toContain("{url}");
    }
  });
  test("saved custom URLs override the service URL default", () => {
    const html = render({ saved: "https://custom.example.test" });
    expect(html).toContain('value="https://custom.example.test"');
    expect(html).not.toContain(`value="${url}"`);
  });
  test("RPC read values can interpolate paths and repeated tokens", () => {
    const fetched = prefillOperationValues(operation, { site_url: "{url}/setup?return={url}" });
    expect(resolveOperationValues(fields, fetched, url)).toEqual({ site_url: `${url}/setup?return=${url}` });
    expect(editableOperationValues(operation, { site_url: "" }, {}, url)).toEqual({ site_url: url });
  });
  test("late URL resolution preserves edits and never transforms passwords", () => {
    const schema: Record<string, OperationField> = { ...fields, password: { type: "password", label: "Password" }, note: { type: "text", label: "Note" } };
    const initial = { site_url: "{url}", password: "literal-{url}", note: "Visit {url}/setup" };
    expect(resolveOperationValues(schema, initial)).toEqual({ password: "literal-{url}" });
    expect(resolveOperationValues(schema, initial, url)).toEqual({ site_url: url, password: "literal-{url}", note: `Visit ${url}/setup` });
    const edited = { ...initial, site_url: "https://my-domain.example", note: "Keep literal {url}" };
    expect(resolveOperationValues(schema, edited, url, new Set(["site_url", "note"]))).toEqual(edited);
  });
  test("unavailable public addresses remain blank and require manual input", () => {
    const html = render({ domain: "" });
    expect(html).not.toContain("{url}");
    expect(html).toContain("public service address is unavailable");
    expect(html).toContain('required=""');
    expect(valuesWithDefaults(fields, {})).toEqual({});
    expect(resolveOperationValues(fields, { site_url: "https://custom.example.test" })).toEqual({ site_url: "https://custom.example.test" });
  });
});
