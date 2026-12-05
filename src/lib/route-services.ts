import { pb, type Service } from "@/lib/pb";

/** Route pickers share this list; private listeners and workers are never targets. */
export async function fetchRouteServices(namespace: string): Promise<Service[]> {
  const services = await pb.collection("services").getFullList<Service>({
    // Services on a private runtime always have type private, so type = 'web' leaves them out.
    // Users can't filter through runtime fields: runtimes are readable only by superusers.
    filter: pb.filter("namespace = {:n} && type = 'web'", { n: namespace }),
    sort: "name",
  });
  // Keep picker eligibility explicit even if an old cache/API response includes
  // private services.
  return services.filter((service) => service.namespace === namespace && service.type === "web");
}
