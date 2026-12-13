import { expect, test } from "bun:test";
import { BaseAuthStore } from "pocketbase";
import { createQueryClient, retryQuery } from "./query-client";

test("cache follows account changes and survives same-user refresh", () => {
  const auth = new BaseAuthStore();
  const client = createQueryClient(auth);
  const key = ["namespaces"];
  auth.save("first", { id: "a" });
  client.setQueryData(key, [1]);
  auth.save("refresh", { id: "a" });
  expect(client.getQueryData(key)).toEqual([1]);
  auth.save("second", { id: "b" });
  expect(client.getQueryData(key)).toBeUndefined();
  client.setQueryData(key, [2]);
  auth.clear();
  expect(client.getQueryData(key)).toBeUndefined();
});

test("only transient query failures receive a single retry", () => {
  for (const status of [400, 401, 403, 404, 409, 429]) expect(retryQuery(0, { status })).toBe(false);
  for (const status of [0, 408, 503]) expect(retryQuery(0, { status })).toBe(true);
  expect(retryQuery(0, { isAbort: true, status: 0 })).toBe(false);
  expect(retryQuery(1, { status: 503 })).toBe(false);
});
