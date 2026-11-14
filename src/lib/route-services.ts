import { pb, type Service } from "@/lib/pb";

/** Route pickers share this list; private listeners and workers are never targets. */
export async function fetchRouteServices(namespace: string): Promise<Service[]> {
  const services = await pb.collection("services").getFullList<Service>({
    filter: pb.filter("namespace = {:n} && type = 'web' && runtime.private = false", { n: namespace }),
    sort: "name",
  });
  // Keep picker eligibility explicit even if an old cache/API response includes
  // private services. The API filter also excludes runtimes marked private.
  return services.filter((service) => service.namespace === namespace && service.type === "web");
}
