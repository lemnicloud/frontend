import { useQuery } from "@tanstack/react-query";
import { pb, serviceHost, type Namespace, type PlatformInfo, type Service } from "@/lib/pb";
import { serviceOperationLink } from "@/lib/operation-url";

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
  const namespace = useQuery({
    queryKey: ["operation-namespace", service?.namespace],
    enabled: enabled && isWeb && !!service?.namespace,
    queryFn: () => pb.collection("namespaces").getOne<Namespace>(service!.namespace),
    staleTime: 60_000,
    retry: false,
  });
  const info = useQuery({
    queryKey: ["info"],
    enabled: enabled && isWeb,
    queryFn: () => pb.send<PlatformInfo>("/api/platform/info", {}),
    staleTime: 30_000,
    retry: false,
  });
  const host = service ? serviceHost(service, namespace.data?.slug, info.data?.services_domain) : "";
  const url = serviceOperationLink(host, "/")?.replace(/\/$/, "");
  return {
    host, url,
    error: source.isError || namespace.isError || info.isError,
    loading: (!service && source.isPending) || (isWeb && (namespace.isPending || info.isPending)),
    retry: () => { if (!knownService) void source.refetch(); if (isWeb) { void namespace.refetch(); void info.refetch(); } },
  };
}
