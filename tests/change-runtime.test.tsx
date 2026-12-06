import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Model, Service } from "../src/lib/pb";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { RuntimeCards, runtimeChangeBody, runtimeChoices } = await import("../src/components/change-runtime");

const region = { id: "sgp1", name: "sgp1", display_name: "Singapore", country: "sg", services_domain: "apps.example" };
const runtime = (over: Record<string, unknown>) => ({
  id: "node", name: "Node.js 24", slug: "node-24", description: "JavaScript", icon: "", example_entrypoint: "node server.js",
  example_build_script: "npm install", application: false, ondemand: true, private: false, version: "24.22.3", ...over,
});
const model = (runtimes: Model["runtimes"]): Model => ({
  id: "model", name: "Model", description: "", pool: "pool", region,
  tiers: [{ id: "x1", name: "x1", cpu: 0.25, memory_mb: 256, credits_per_hour: 0 }],
  runtimes,
});
const service = (over: Record<string, unknown>) => ({ id: "svc", name: "web", tier: "x1", runtime: "node", entrypoint: "node server.js", build_script: "", compiled: false, target_binary: "", ondemand: false, ...over }) as Service;

const models = [model([
  runtime({}),
  runtime({ id: "bun", name: "Bun", slug: "bun", version: "1.4.5", ondemand: false }),
  runtime({ id: "workerd", name: "workerd", slug: "workerd", version: "1.20261202.1", min_cpu: 0.5 }),
  runtime({ id: "wordpress", name: "WordPress", slug: "wordpress", application: true }),
])];

describe("changing a service's runtime", () => {
  test("offers every runtime the service can move to, with the reason it can't", () => {
    const choices = runtimeChoices(models, service({ ondemand: true }));
    expect(choices.map((c) => c.runtime.id)).toEqual(["node", "bun", "workerd"]);
    expect(choices[0]).toMatchObject({ current: true, problem: "" });
    expect(choices[1].problem).toContain("On-demand");
    expect(choices[2].problem).toContain("0.5 vCPU");
    // Without On-demand, Bun is a legal target; the tier still rules out workerd.
    const plain = runtimeChoices(models, service({}));
    expect(plain[1].problem).toBe("");
    expect(plain[2].problem).toContain("0.5 vCPU");
  });

  test("saves the runtime, the commands and compiled only when the new runtime publishes one", () => {
    const node = models[0].runtimes[0];
    const bun = models[0].runtimes[1];
    expect(runtimeChangeBody(node, { entrypoint: " node server.js ", build_script: " npm i ", compiled: true, target_binary: " bin/server" })).toEqual({
      runtime: "node", entrypoint: "node server.js", build_script: "npm i", compiled: false, target_binary: "",
    });
    expect(runtimeChangeBody({ ...bun, compiled_default: true }, { entrypoint: "", build_script: "bun i", compiled: true, target_binary: " bin/server " })).toEqual({
      runtime: "bun", entrypoint: "", build_script: "bun i", compiled: true, target_binary: "bin/server",
    });
  });

  test("draws the cards like service creation, with the reasons listed under them", () => {
    const choices = runtimeChoices(models, service({ ondemand: true }));
    const html = renderToStaticMarkup(createElement(RuntimeCards, { choices, value: "node", onChange: () => {} }));
    expect(html).toContain("Node.js 24");
    expect(html).toContain("24.22.3");
    expect(html).toContain("1.4.5");
    expect(html).toContain("The service runs this runtime now.");
    expect(html).toContain("Bun: This runtime doesn&#x27;t support On-demand.");
    expect(html).toContain("workerd: This runtime needs at least 0.5 vCPU.");
    expect(html).toContain("disabled");
    expect(html).not.toContain("WordPress");
    const chosen = renderToStaticMarkup(createElement(RuntimeCards, { choices, value: "bun", onChange: () => {} }));
    expect(chosen).toContain("The next deploy builds the service on Bun.");
  });
});
