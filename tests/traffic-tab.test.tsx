import { expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type { Service } from "../src/lib/pb";

// PocketBase's browser client needs an origin; rendering this regression needs no DOM.
Object.defineProperty(globalThis, "window", { value: { location: { origin: "http://localhost" } }, configurable: true });
const { PortsCard } = await import("../src/components/service-ports");

test("Traffic ports render for old releases with null additional_ports", () => {
  for (const additional_ports of [null, undefined]) {
    const service = { id: "legacy", port: 3000, additional_ports, expand: { release: { port: 3000, additional_ports: null } } } as Service;
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><PortsCard service={service} /></QueryClientProvider>);
    expect(html).toContain("Additional ports");
    expect(html).not.toContain("Saved ports differ");
  }
});

test("Traffic ports still identify saved ports awaiting deployment", () => {
  const service = { id: "new-ports", port: 3000, additional_ports: [{ slot: 2, port: 9090 }], expand: { release: { port: 3000, additional_ports: null } } } as Service;
  const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><PortsCard service={service} /></QueryClientProvider>);
  expect(html).toContain("Saved ports differ");
});

const { DestinationPortSelect } = await import("../src/components/route-destination-port");

test("another service locks its destination to primary with an explanation", () => {
  const html = renderToStaticMarkup(<DestinationPortSelect target={{ port: 8080, additional_ports: [{ slot: 2, port: 9090 }] }} slot={2} own={false} onChange={() => {}} />);
  expect(html).toContain("Primary · 8080");
  expect(html).toContain('disabled=""');
  expect(html).toContain("bg-muted/60");
  expect(html).toContain("Only the primary port can be reached on another service.");
  expect(html).not.toContain("Additional port 2");
});

test("own service destination stays editable and shows its selected additional port", () => {
  const html = renderToStaticMarkup(<DestinationPortSelect target={{ port: 3000, additional_ports: [{ slot: 2, port: 9090, label: "Metrics" }] }} slot={2} own={true} onChange={() => {}} />);
  expect(html).toContain("Metrics · Additional port 2 · 9090");
  expect(html).not.toContain('disabled=""');
  expect(html).not.toContain("Only the primary port");
});
