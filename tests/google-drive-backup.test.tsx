import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { BackupDestination } = await import("../src/components/backup-destination");
const { GoogleDriveIntegration } = await import("../src/components/backup-providers/google-drive");
const { jobPayload } = await import("../src/lib/scheduled-jobs");

function renderConnections(element: React.ReactNode, available = true) {
  const client = new QueryClient();
  client.setQueryData(["backup-connections", "ns"], { google_drive_available: available, items: [{ id: "connection", name: "My Drive", provider: "google_drive", folder_id: "folder" }] });
  return renderToStaticMarkup(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

test("schedule destination only selects an account and links to integrations without losing its draft", () => {
  const html = renderConnections(<BackupDestination namespace="ns" namespaceSlug="my-team" value="connection" onChange={() => {}} />);
  expect(html).toContain("Google Drive account");
  expect(html).toContain('href="/app/ns/my-team/settings/integrations"');
  expect(html).toContain('target="_blank"');
  expect(html).toContain("Manage integrations");
  expect(html).not.toContain("opens in a new tab");
  expect(html).not.toContain("Each export is a full");
  expect(html).not.toContain("storage quota applies");
  expect(html).not.toContain("Connect Google Drive");
  expect(html).not.toContain("Disconnect");
  expect(html).not.toContain("New connection name");
});

// Match the button itself, since the integration description also says “Connect Google Drive”.
function connectButton(html: string) {
  const buttons = html.match(/<button\b[^>]*>.*?<\/button>/gs) ?? [];
  const button = buttons.find((item) => item.includes("Connect Google Drive"));
  expect(button).toBeDefined();
  return button!;
}

test("integration management presents accounts and writer actions without exposing credentials", () => {
  const html = renderConnections(<GoogleDriveIntegration namespace="ns" namespaceSlug="my-team" canManage={true} />);
  expect(html).toContain("My Drive");
  expect(connectButton(html)).not.toContain(' disabled=""');
  expect(html).toContain('href="https://drive.google.com/drive/folders/folder"');
  expect(html).toContain('aria-label="Actions for My Drive"');
  expect(html).not.toContain("rclone");
  expect(html).not.toContain("client_secret");
  expect(html).not.toContain("refresh_token");
});

test("integration readers can see accounts and folders but cannot connect or disconnect", () => {
  const html = renderConnections(<GoogleDriveIntegration namespace="ns" namespaceSlug="my-team" canManage={false} />);
  expect(html).toContain("My Drive");
  expect(html).toContain('href="https://drive.google.com/drive/folders/folder"');
  expect(connectButton(html)).toContain(' disabled=""');
  expect(html).not.toContain('aria-label="Actions for My Drive"');
});

test("unconfigured Google Drive explains availability and disables connecting", () => {
  const html = renderConnections(<GoogleDriveIntegration namespace="ns" namespaceSlug="my-team" canManage={true} />, false);
  expect(html).toContain("Google Drive isn’t available on this platform yet.");
  expect(connectButton(html)).toContain(' disabled=""');
});

test("editing backup schedules preserves the destination and retention settings", () => {
  const draft = jobPayload({ id: "job", name: "Daily export", kind: "volume.export", target_id: "volume", expression: "0 0 * * *", timezone: "UTC", enabled: true, config: { connection: "drive-connection", keep_last: 7 } } as any);
  expect(draft.config).toEqual({ connection: "drive-connection", keep_last: 7 });
  expect(draft.kind).toBe("volume.export");
});
