import { expect, test } from "bun:test";
import type { Service } from "../src/lib/pb";
import { finishServiceSetup } from "../src/lib/service-setup";

for (const failing of ["env", "deploy"]) test(`retry setup after ${failing} failure reuses the service and environment`, async () => {
  const setup = { service: { id: "created-service" } as Service, environment: { vars: [{ key: "GREETING", value: "hello" }] } };
  const calls: string[] = [];
  let fail = true;
  const send = async (path: string) => { calls.push(path); if (fail && path.endsWith(`/${failing}`)) throw new Error("offline"); };
  await expect(finishServiceSetup(setup, send)).rejects.toThrow("offline");
  fail = false;
  expect(await finishServiceSetup(setup, send)).toBe(setup.service);
  expect(calls.every((path) => path.startsWith("/api/services/created-service/"))).toBe(true);
  expect(calls.slice(-2)).toEqual(["/api/services/created-service/env", "/api/services/created-service/deploy"]);
});

test("setup without environment only deploys", async () => {
  const paths: string[] = [];
  await finishServiceSetup({ service: { id: "svc" } as Service }, async (path) => { paths.push(path); });
  expect(paths).toEqual(["/api/services/svc/deploy"]);
});
