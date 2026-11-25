import { expect, test } from "bun:test";
import { createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";

const origin = "https://console.example.test";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin } } });
const { loginRedirectHref } = await import("../src/pages/Login");

test("login restores a protected deep link under the console base path", () => {
  const path = "/ns/angel/services/my-app/monitoring";
  const root = createRootRoute();
  const serviceTab = createRoute({ getParentRoute: () => root, path: "/ns/$ns/services/$service/$tab" });
  const router = createRouter({
    routeTree: root.addChildren([serviceTab]),
    history: createMemoryHistory({ initialEntries: ["/app/login"] }),
    basepath: "/app",
    origin,
  });

  for (const next of [path, `/app${path}`, `${path}?range=1h#logs`]) {
    const search = new URLSearchParams({ next });
    const href = loginRedirectHref(search.get("next"), origin, router.basepath);
    expect(router.buildLocation({ href }).publicHref).toBe(next.startsWith("/app/") ? next : `/app${next}`);
  }
});

test("login uses its default destination when next is missing or external", () => {
  for (const next of [null, "", "https://other.example.test/", "//other.example.test/", "/\\other.example.test/"]) {
    expect(loginRedirectHref(next, origin, "/app")).toBeUndefined();
  }
});
