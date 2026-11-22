import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { BackupDestination } = await import("../src/components/backup-destination");
const { jobPayload } = await import("../src/lib/scheduled-jobs");

test("backup connection UI presents Google Drive without provider configuration", () => {
  const client = new QueryClient();
  client.setQueryData(["backup-connections", "ns"], { google_drive_available: true, items: [{ id: "connection", name: "My Drive", provider: "google_drive", folder_id: "folder" }] });
  const html = renderToStaticMarkup(<QueryClientProvider client={client}><BackupDestination namespace="ns" value="connection" onChange={() => {}} /></QueryClientProvider>);
  expect(html).toContain("Google Drive account");
  expect(html).toContain("Connect Google Drive");
  expect(html).toContain('href="https://drive.google.com/drive/folders/folder"');
  expect(html).toContain("Disconnect");
  expect(html).not.toContain("rclone");
  expect(html).not.toContain("client_secret");
  expect(html).not.toContain("refresh_token");
});

test("unconfigured Google Drive shows an operator setup message", () => {
  const client = new QueryClient();
  client.setQueryData(["backup-connections", "ns"], { google_drive_available: false, items: [] });
  const html = renderToStaticMarkup(<QueryClientProvider client={client}><BackupDestination namespace="ns" value="" onChange={() => {}} /></QueryClientProvider>);
  expect(html).toContain("enabled by the platform operator");
  expect(html).toContain('disabled=""');
});

test("editing backup schedules preserves the destination and retention settings", () => {
  const draft = jobPayload({ id: "job", name: "Daily export", kind: "volume.export", target_id: "volume", expression: "0 0 * * *", timezone: "UTC", enabled: true, config: { connection: "drive-connection", keep_last: 7 } } as any);
  expect(draft.config).toEqual({ connection: "drive-connection", keep_last: 7 });
  expect(draft.kind).toBe("volume.export");
});
