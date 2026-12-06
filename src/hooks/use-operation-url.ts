import { useQuery } from "@tanstack/react-query";
import { pb, type Namespace, type Service } from "@/lib/pb";
import { serviceOperationLink } from "@/lib/operation-url";
import { useServiceHost } from "@/components/service-controls";

/** The same platform-generated HTTPS origin used by application setup links. */
export function useOperationURL(serviceId: string, knownService?: Service, enabled = true) {
  const source = useQuery({
    queryKey: ["operation-service", serviceId],
    enabled: enabled && !knownService,
    queryFn: () => pb.collection("services").getOne<Service>(serviceId),
    staleTime: 30_000,
    retry: false,
  });
  const service = knownService ?? source.data;
  const isWeb = service?.type === "web";
  // The service's URL carries its host. Without one, it's built from the namespace and region.
  const needsNamespace = isWeb && !service?.url;
  const namespace = useQuery({
    queryKey: ["operation-namespace", service?.namespace],
    enabled: enabled && needsNamespace && !!service?.namespace,
    queryFn: () => pb.collection("namespaces").getOne<Namespace>(service!.namespace),
    staleTime: 60_000,
    retry: false,
  });
  const host = useServiceHost(service, namespace.data?.slug);
  const url = serviceOperationLink(host, "/")?.replace(/\/$/, "");
  return {
    host, url,
    error: source.isError || namespace.isError,
    loading: (!service && source.isPending) || (needsNamespace && namespace.isPending),
    retry: () => { if (!knownService) void source.refetch(); if (needsNamespace) void namespace.refetch(); },
  };
}
