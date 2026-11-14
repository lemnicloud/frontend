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
