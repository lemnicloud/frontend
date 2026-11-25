import { expect, test } from "bun:test";

if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { pb, namespaceWriteErrorMessage } = await import("../src/lib/pb");

test.each([
  ["PATCH", "/api/collections/services/records/example", 404, "The requested resource wasn't found.", "Permission denied or resource not found."],
  ["POST", "/api/services/example/deploy", 404, "Service not found.", "Permission denied or resource not found."],
  ["DELETE", "/api/volumes/example/snapshots/snapshot", 404, "Snapshot not found.", "Snapshot not found."],
  ["GET", "/api/services/example/env", 404, "Service not found.", "Service not found."],
  ["POST", "/api/services/example/operations/install/read", 404, "Service not found.", "Service not found."],
  ["POST", "/api/namespaces/example/scheduled-jobs/preview", 404, "Namespace not found.", "Namespace not found."],
  ["POST", "/api/collections/users/auth-with-password", 404, "Not found.", "Not found."],
  ["PATCH", "/api/collections/services/records/example", 403, "Verify your email.", "Verify your email."],
] as const)("%s %s (%d) shows the appropriate message", async (method, path, status, message, expected) => {
  const data = { reason: { code: "example", message: "Details" } };
  const fetch = (async (input) => {
    const response = Response.json({ message, status, data }, { status });
    Object.defineProperty(response, "url", { value: String(input) });
    return response;
  }) as typeof globalThis.fetch;

  await expect(pb.send(path, { method, fetch })).rejects.toMatchObject({
    status,
    message: expected,
    response: { message: expected, data },
  });
});

test("file writes share the fallback and keep specific errors", () => {
  expect(namespaceWriteErrorMessage(404, "Volume not found.")).toBe("Permission denied or resource not found.");
  expect(namespaceWriteErrorMessage(404, "Upload expired.")).toBe("Upload expired.");
});
