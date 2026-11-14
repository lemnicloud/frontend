import { expect, spyOn, test } from "bun:test";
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
  expect(html).toContain("Metrics · 9090");
  expect(html).not.toContain('disabled=""');
  expect(html).not.toContain("Only the primary port");
});


const { pb } = await import("../src/lib/pb");
const { fetchRouteServices } = await import("../src/lib/route-services");

test("route pickers exclude PostgreSQL, workers, and services outside the namespace", async () => {
  const rows = [
    { id: "web", name: "Website", namespace: "ns", type: "web" },
    { id: "postgres", name: "PostgreSQL", namespace: "ns", type: "private" },
    { id: "worker", name: "Jobs", namespace: "ns", type: "worker" },
    { id: "other", name: "Other namespace", namespace: "elsewhere", type: "web" },
  ];
  const collection = spyOn(pb, "collection").mockReturnValue({
    getFullList: async (options: { filter: string }) => {
      expect(options.filter).toContain("type = 'web'");
      expect(options.filter).toContain("runtime.private = false");
      return rows;
    },
  } as any);
  try {
    expect((await fetchRouteServices("ns")).map((service) => service.id)).toEqual(["web"]);
  } finally {
    collection.mockRestore();
  }
});


test("own primary port is excluded from route choices", () => {
  const html = renderToStaticMarkup(<DestinationPortSelect target={{ port: 3000, additional_ports: [{ slot: 2, port: 9090 }] }} slot={0} own={true} onChange={() => {}} />);
  expect(html).not.toContain("Primary · 3000");
  expect(html).toContain("Choose additional port");
});

test("a service with no additional ports cannot offer its primary port as a route", () => {
  const html = renderToStaticMarkup(<DestinationPortSelect target={{ port: 3000, additional_ports: null }} slot={0} own={true} onChange={() => {}} />);
  expect(html).not.toContain("Primary · 3000");
  expect(html).toContain('disabled=""');
  expect(html).toContain("Add an additional port");
});

const { RoutesCard } = await import("../src/components/service-routes");
const { RouteRuleCard } = await import("../src/components/route-rule-card");

test("Traffic tab displays saved routes with the creation card layout and exact-path links", () => {
  const service = { id: "app", namespace: "ns", name: "hello", port: 3000, additional_ports: [{ slot: 1, port: 4000, label: "metrics" }] } as Service;
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["service-routes", service.id], [{ id: "route", path: "/events", target: service.id, target_port: 1, exact: true, strip_path: true }]);
  client.setQueryData(["services", service.namespace, "route-targets"], []);
  const html = renderToStaticMarkup(<QueryClientProvider client={client}><RoutesCard service={service} host="hello.example.com" /></QueryClientProvider>);
  expect(html).toContain("Default route");
  expect(html).toContain("All unmatched paths");
  expect(html).toContain("When the path matches");
  expect(html).toContain("Send to service");
  expect(html).toContain("metrics · 4000");
  expect(html).toContain('href="https://hello.example.com/events"');
  expect(html).not.toContain('href="https://hello.example.com/events/"');
  expect(html).toContain("Strip path");
  expect(html).toContain("bg-primary/5");
  expect(html).not.toContain("bg-linear");
});

test("shared editable route cards retain path options and restrict own primary port", () => {
  const html = renderToStaticMarkup(<RouteRuleCard rule={{ path: "/events", target: "self", target_port: 0, exact: false, strip_path: true }} index={0} ownId="self" targets={[{ id: "self", name: "hello", port: 3000, additional_ports: [{ slot: 1, port: 4000 }] }]} onChange={() => {}} />);
  expect(html).toContain("New path rule");
  expect(html).toContain("/events/*");
  expect(html).toContain("/*");
  expect(html).not.toContain("/events/…");
  expect(html).toContain("Choose additional port");
  expect(html).not.toContain("Primary · 3000");
  expect(html).toContain("Strip path");
  expect(html).toContain("Prefix");
  expect(html).toContain("Exact");
});

test("saved prefix routes retain slash links and legacy primary destinations remain readable", () => {
  const html = renderToStaticMarkup(<RouteRuleCard rule={{ path: "/legacy", target: "app", target_port: 0, exact: false, strip_path: false }} index={0} ownId="app" targets={[{ id: "app", name: "hello", port: 3000, additional_ports: null }]} host="hello.example.com" />);
  expect(html).toContain('href="https://hello.example.com/legacy/"');
  expect(html).toContain("Primary · 3000");
  expect(html).toContain("Keep path");
  expect(html).toContain("/legacy/*");
  expect(html).not.toContain("/legacy/…");
  expect(html).not.toContain("Remove the route");
});
