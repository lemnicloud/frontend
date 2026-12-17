import { useQuery } from "@tanstack/react-query";
import { pb } from "@/lib/pb";
import { usableTemplates } from "@/lib/service-templates";

/**
 * The templates operators offer. Read once each time the form opens, so a question can't change
 * while someone is answering it.
 */
export function useServiceTemplates() {
  return useQuery({
    queryKey: ["service-templates"],
    queryFn: async () => usableTemplates((await pb.send<{ items: unknown }>("/api/platform/service-templates", {})).items),
    staleTime: Infinity,
    gcTime: 0,
  });
}
