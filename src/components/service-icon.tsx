import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Boxes, Globe, Lock, Workflow } from "lucide-react";
import { pb, type Service, type ServiceIcon as ServiceIconRecord } from "@/lib/pb";
import { cn } from "@/lib/utils";

/** Icon URLs for a namespace's web services, by service id. */
export function useServiceIcons(nsId?: string) {
  return useQuery({
    queryKey: ["service-icons", nsId],
    enabled: !!nsId,
    refetchInterval: 60_000,
    queryFn: async () => {
      const icons = await pb.collection("service_icons").getFullList<ServiceIconRecord>({ filter: pb.filter("namespace = {:n}", { n: nsId }) });
      return new Map(icons.filter((i) => i.icon).map((i) => [i.service, pb.files.getURL(i, i.icon)]));
    },
  });
}

/** A service's own icon on a plain tile, or its type's icon when it has none. */
export function ServiceIcon({ service, src, variant = "tile", className }: { service: Pick<Service, "type">; src?: string; variant?: "tile" | "brand"; className?: string }) {
  const [broken, setBroken] = useState<string>();
  const Fallback = service.type === "private" ? Lock : service.type === "worker" ? Workflow : variant === "brand" ? Globe : Boxes;
  if (src && broken !== src) {
    return (
      <div className={cn("flex shrink-0 items-center justify-center border bg-card", className)}>
        <img src={src} alt="" className="size-3/5 object-contain" onError={() => setBroken(src)} />
      </div>
    );
  }
  return (
    <div className={cn("flex shrink-0 items-center justify-center", variant === "brand" ? "brand-gradient text-white" : "border bg-muted/30 text-muted-foreground", className)}>
      <Fallback className={variant === "brand" ? "size-5" : "size-4"} />
    </div>
  );
}
