import { useQuery } from "@tanstack/react-query";
import { pb, type Service } from "@/lib/pb";

export type LatestDeployment = { id: string; service: string; release: string; kind: string; status: string; created: string; commit_sha: string };

export function namespaceServicesQuery(namespace?: string) {
  return { queryKey: ["services", namespace], enabled: !!namespace, queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("namespace = {:n}", { n: namespace }), sort: "name", expand: "release" }) };
}
export function useNamespaceServices(namespace?: string, live = false) {
  return useQuery({ ...namespaceServicesQuery(namespace), refetchInterval: live ? 60_000 : false });
}
export function latestDeploymentsQuery(namespace?: string, sourceOnly = false) {
  return { queryKey: ["deployments", namespace, "latest", sourceOnly], enabled: !!namespace, queryFn: () => pb.send<LatestDeployment[]>(`/api/namespaces/${namespace}/latest-deployments`, { query: { source_only: sourceOnly } }) };
}
export function useLatestDeployments(namespace?: string, sourceOnly = false, live = false) {
  return useQuery({ ...latestDeploymentsQuery(namespace, sourceOnly), refetchInterval: live ? 60_000 : false });
}
