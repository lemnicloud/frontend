import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
// The production API client reads its same-origin base at module initialization.
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { ServiceOperations, PostInstallPage, PostInstallProgress, operationDefaults, prefillOperationValues } = await import("../src/components/service-operations");
const fields = { enabled: { type: "boolean" as const, label: "Enabled", required: true }, interval: { type: "integer" as const, label: "Interval", default: 120 }, password: { type: "password_random" as const, label: "Password", password_charset: "abcABC123!@" }, title: { type: "text" as const, label: "Title", default: "Default title", placeholder: "Default title" } };
const setup = { title: "Create administrator", submit_label: "Create administrator", fields, post_install: true };
const manage = { title: "Change site settings", fields };
function render(postInstall: boolean, page = false, ready = true, extraSetup = false, hasDescriptor = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (hasDescriptor) client.setQueryData(["service-operations", "svc", undefined], { descriptor: { protocol: 1, operations: { setup, ...(extraSetup ? { mail: { ...setup, title: "Configure email" } } : {}), settings: manage } }, descriptor_hash: "digest", runtime_version: "v2" });
  if (ready && hasDescriptor) client.setQueryData(["service-operation-inspection", "svc", undefined, "v2", "digest"], { status: "ready", operations: { setup: { available: true }, settings: { available: true } } });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, page ? createElement(PostInstallPage, { service: { id: "svc", name: "pocketbase" } as any, onFinish: () => {} }) : createElement(ServiceOperations, { service: { id: "svc" } as any, postInstall })));
}
describe("runtime operation forms", () => {
  test("Actions includes all operations, including post-install actions", () => { const html = render(false); expect(html).toContain("Create administrator"); expect(html).toContain("Change site settings"); expect(html).not.toContain("Recent operations"); });
  test("post-install filters without changing Actions", () => { const html = render(true); expect(html).toContain("Create administrator"); expect(html).not.toContain("Change site settings"); expect(render(false)).toContain("Change site settings"); });
  test("full-page setup uses connected steps and only flagged forms", () => {
    const html = render(true, true);
    expect(html).toContain("Configuring application");
    expect(html).toContain('aria-label="Service setup progress"');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("Deploy"); expect(html).not.toContain(">Set up<"); expect(html).toContain("Ready");
    expect(html).toContain("Step 2 of 3"); expect(html).toContain("Skip for now");
    expect(html).not.toContain("Change site settings"); expect(html).not.toContain('role="dialog"');
    expect(html).toContain("Generate password"); expect(html).toContain('type="password"');
    expect(html).toContain('placeholder="Default title"');
    const form = html.match(/<form\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/form>/)!;
    const submits = html.match(/<button\b[^>]*type="submit"[^>]*>[\s\S]*?<\/button>/g)!;
    expect(submits).toHaveLength(1);
    expect(form[2]).not.toContain('type="submit"');
    expect(submits[0]).toContain(`form="${form[1]}"`);
    expect(submits[0]).toContain("Create administrator");
    expect(html.indexOf(submits[0])).toBeGreaterThan(html.indexOf("Skip for now"));
    expect(html).not.toContain("Next action"); expect(html).not.toContain("Finish setup");
  });
  test("deployment stays in a waiting stage until inspection is ready", () => {
    const html = render(true, true, false);
    expect(html).toContain("Getting pocketbase ready");
    expect(html).toContain("Configuring application");
    expect(html).not.toContain("Generate password");
  });
  test("unknown operations show an unnumbered loading placeholder instead of Ready", () => {
    const html = render(true, true, false, false, false);
    expect(html).toContain("Loading setup steps…");
    expect(html).toContain('data-state="loading"');
    expect(html).not.toContain(">Ready<");
    expect(html).not.toContain("Step 2");
    expect(html).not.toContain(">2</span>");
  });
  test("progress marks completed, current and upcoming stages", () => {
    const html = renderToStaticMarkup(createElement(PostInstallProgress, { step: 1, steps: ["Deploy", "Create administrator", "Ready"] }));
    expect(html.match(/data-state="complete"/g)?.length).toBe(1);
    expect(html.match(/data-state="current"/g)?.length).toBe(1);
    expect(html.match(/data-state="upcoming"/g)?.length).toBe(1);
  });
  test("each flagged operation gets its own numbered timeline step", () => {
    const html = render(true, true, true, true);
    expect(html).toContain("Step 2 of 4");
    expect(html).toContain("Configure email");
    expect(html).toContain("Create administrator");
    expect(html).not.toContain("Change site settings");
    expect(html.match(/data-state=/g)?.length).toBe(4);
    // Only the active operation has a form; later actions are timeline steps.
    expect(html.match(/<form/g)?.length).toBe(1);
  });
  test("advancing selects the next operation and preserves skipped status", () => {
    const html = renderToStaticMarkup(createElement(PostInstallProgress, { step: 2, steps: ["Deploy", "Create administrator", "Configure email", "Ready"], completedSteps: [0], skippedSteps: [1] }));
    expect(html.match(/data-state="complete"/g)?.length).toBe(1);
    expect(html.match(/data-state="skipped"/g)?.length).toBe(1);
    expect(html).toContain('data-state="current"');
    expect(html).toContain("Step 3");
    expect(html).toContain("Configure email");
  });
  test("prefill never hydrates password fields", () => { expect(prefillOperationValues(setup, { password: "never-prefill-a-secret" })).toEqual(operationDefaults(setup)); });
  test("false defaults and passwords are handled explicitly", () => { expect(operationDefaults(setup)).toEqual({ enabled: false, interval: 120, title: "Default title" }); });
  test("prefill preserves zero, false and explicit null while falling back for absent keys", () => { expect(prefillOperationValues(setup, { interval: 0, enabled: false, title: null })).toEqual({ interval: 0, enabled: false, title: null }); expect(prefillOperationValues(setup, {})).toEqual(operationDefaults(setup)); });
});

describe("read-only operation tables", () => {
  const userOperation = { title: "Change user password", hidden: true, fields: { username: { type: "text" as const, label: "Username", required: true, default: "untrusted-default" }, password: { type: "password_random" as const, label: "New password", required: true, password_charset: "abcABC123!" } } };
  const table = { title: "Database users", row_key: "id", columns: { username: { label: "Username", type: "text" } }, actions: { "user.create": { label: "Create user" } }, row_actions: { "password.change": { label: "Change password", bind: { username: "username" } } } };
  test("only standalone operations are forms; table actions stay in the table", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(["service-operations", "svc", undefined], { descriptor: { protocol: 1, operations: { admin: setup, "password.change": userOperation, "user.create": { ...userOperation, title: "Create database user" } }, tables: { users: table } }, descriptor_hash: "digest", runtime_version: "v2" });
    client.setQueryData(["service-operation-inspection", "svc", undefined, "v2", "digest"], { status: "ready", operations: { admin: { available: true }, "user.create": { available: true } }, tables: { users: { available: true } } });
    client.setQueryData(["operation-table", "svc", "users", "v2", "digest", ""], { rows: [{ id: "123", revision: "r1", values: { username: '<script>alert("x")</script>' } }] });
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ServiceOperations, { service: { id: "svc" } as any })));
    expect(html).toContain("Database users"); expect(html).toContain("Create user");
    expect(html.match(/<form/g)).toHaveLength(1);
    expect(html).not.toContain("Change user password"); expect(html).not.toContain("Create database user");
    expect(html).toContain("&lt;script&gt;"); expect(html).not.toContain('<script>alert');
    expect(html).toContain("overflow-x-auto");
  });
  test("row target is read-only and cannot enter editable payload even through defaults", async () => {
    const { OperationForm, editableOperationValues } = await import("../src/components/service-operations");
    const { tableBoundValues } = await import("../src/components/operation-tables");
    const row = { id: "123", revision: "r1", values: { username: 'fixed " user' } };
    const bound = tableBoundValues(table, "password.change", row);
    expect(bound).toEqual({ username: 'fixed " user' });
    expect(editableOperationValues(userOperation, { password: "new-secret" }, bound)).toEqual({ password: "new-secret" });
    const client = new QueryClient();
    const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(OperationForm, { serviceId: "svc", operationKey: "password.change", operation: userOperation, digest: "digest", version: "v2", available: true, reason: "", context: { table: "users", action: "password.change", row_key: row.id, row_revision: row.revision }, boundValues: bound, presentation: "dialog", onCancel: () => {} })));
    expect(html).toContain("fixed &quot; user"); expect(html).not.toContain('value="untrusted-default"');
    expect(html.match(/<input/g)).toHaveLength(1); expect(html).toContain('type="password"');
    expect(html).not.toContain('data-slot="card"'); expect(html).not.toContain('data-slot="card-title"');
    expect(html).toContain("Cancel");
  });
  test("matching database defaults true while explicit false survives submission", async () => {
    const { editableOperationValues } = await import("../src/components/service-operations");
    const operation = { title: "Create user", fields: { create_database: { type: "boolean" as const, label: "Create matching database", default: true } } };
    expect(operationDefaults(operation)).toEqual({ create_database: true });
    expect(editableOperationValues(operation, { create_database: false }, {})).toEqual({ create_database: false });
  });
});
