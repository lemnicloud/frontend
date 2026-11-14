import type { AdditionalPort } from "@/lib/pb";

/** Empty JSON fields in older PocketBase records are null, not just undefined. */
export function portNumbers(ports?: AdditionalPort[] | null) {
  return (ports ?? []).map(({ slot, port }) => ({ slot, port })).sort((a, b) => a.slot - b.slot);
}

export const ownServiceTarget = "self";
export interface CreationRoute {
  path: string;
  target: string;
  target_port: number;
  exact: boolean;
  strip_path: boolean;
}

export function routePath(raw: string) { return `/${raw.trim().replace(/^\/+|\/+$/g, "")}`; }

export function creationRoutesProblem(routes: CreationRoute[], ports: AdditionalPort[]) {
  if (routes.length > 20) return "A service can have up to 20 routes.";
  const seen = new Set<string>();
  for (const route of routes) {
    const path = routePath(route.path);
    if (path.length > 128 || !/^(\/[A-Za-z0-9._~-]+)+$/.test(path) || path.split("/").some((part) => part === "." || part === "..")) return "Enter a route path such as /api (up to 128 characters).";
    const lower = path.toLowerCase();
    for (const reserved of ["/.well-known/angelcloud", "/.well-known/acme-challenge"]) {
      if (lower === reserved || lower.startsWith(`${reserved}/`) || (!route.exact && reserved.startsWith(`${lower}/`))) return `${path} is reserved for the platform.`;
    }
    const key = `${lower}:${route.exact}`;
    if (seen.has(key)) return `${path} already has ${route.exact ? "an exact" : "a prefix"} route.`;
    seen.add(key);
    if (!route.target || !Number.isInteger(route.target_port) || route.target_port < 0 || route.target_port > 9 || (route.target !== ownServiceTarget && route.target_port !== 0) || (route.target === ownServiceTarget && route.target_port !== 0 && !ports.some((p) => p.slot === route.target_port))) return `Choose a configured destination port for ${path}.`;
  }
  return "";
}

export async function saveCreationRoutes(serviceId: string, routes: CreationRoute[], send: (path: string, options: { method: string; body: Record<string, unknown> }) => Promise<unknown>) {
  for (const route of routes) {
    await send(`/api/services/${serviceId}/routes`, { method: "POST", body: { ...route, path: routePath(route.path), target: route.target === ownServiceTarget ? serviceId : route.target } });
  }
}

/** A runtime's Traffic step also lets its owner choose a worker instead of HTTP. */
export function creationStepTitles(traffic: boolean) {
  return ["Service", "Source", ...(traffic ? ["Traffic"] : []), "Resources", "Compute"];
}
