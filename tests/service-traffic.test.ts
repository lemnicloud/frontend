import { describe, expect, test } from "bun:test";
import { creationRoutesProblem, ownServiceTarget, portNumbers, saveCreationRoutes, type CreationRoute } from "../src/lib/service-traffic";

const route = (patch: Partial<CreationRoute> = {}): CreationRoute => ({ path: "/metrics", target: ownServiceTarget, target_port: 2, exact: false, strip_path: false, ...patch });
const ports = [{ slot: 2, port: 9090 }];

describe("legacy port records", () => {
  test("null and missing JSON port lists compare as empty lists", () => {
    expect(portNumbers(null)).toEqual([]);
    expect(portNumbers(undefined)).toEqual([]);
    expect(portNumbers([{ slot: 9, port: 9009, label: "Admin" }, ...ports])).toEqual([{ slot: 2, port: 9090 }, { slot: 9, port: 9009 }]);
  });
});

describe("creation route destinations", () => {
  test("supports own additional ports and another service's primary port", () => {
    expect(creationRoutesProblem([route(), route({ path: "/api", target: "other", target_port: 0 })], ports)).toBe("");
    expect(creationRoutesProblem([route({ target_port: 0 })], ports)).toContain("destination port");
    expect(creationRoutesProblem([route({ target: "other" })], ports)).toContain("destination port");
    expect(creationRoutesProblem([route()], [])).toContain("destination port");
  });
  test("validates paths, reserved paths, and duplicate match types", () => {
    for (const path of ["", "/", "/api/../admin", "/api//users", "/api?token=value", "/.well-known", "/.well-known/acme-challenge/token"]) {
      expect(creationRoutesProblem([route({ path })], ports)).not.toBe("");
    }
    expect(creationRoutesProblem([route({ path: "api/" }), route({ path: "/API" })], ports)).toContain("already has");
    expect(creationRoutesProblem([route({ path: "/api" }), route({ path: "/api", exact: true })], ports)).toBe("");
    expect(creationRoutesProblem([route({ path: "/.well-known", exact: true })], ports)).toBe("");
  });
  test("saves the real service ID and configured options before resolving", async () => {
    const requests: unknown[] = [];
    await saveCreationRoutes("created-service", [route({ path: " metrics/ ", exact: true, strip_path: true }), route({ path: "/api", target: "other", target_port: 0 })], async (path, options) => { requests.push({ path, ...options }); });
    expect(requests).toEqual([
      { path: "/api/services/created-service/routes", method: "POST", body: { path: "/metrics", target: "created-service", target_port: 2, exact: true, strip_path: true } },
      { path: "/api/services/created-service/routes", method: "POST", body: { path: "/api", target: "other", target_port: 0, exact: false, strip_path: false } },
    ]);
  });
  test("propagates a rejected route and stops setup", async () => {
    let calls = 0;
    await expect(saveCreationRoutes("created", [route(), route({ path: "/api" })], async () => { calls++; throw new Error("Route rejected"); })).rejects.toThrow("Route rejected");
    expect(calls).toBe(1);
  });
});
