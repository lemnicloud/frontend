import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Boxes, Globe, Lock, Workflow } from "lucide-react";
import { pb, type Service } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { useIconInvert } from "@/lib/icon-contrast";

/** A service's icon as a data URL, or "" when it has none: its runtime's icon for an application, or its own site's favicon. */
function useServiceFavicon(service: Pick<Service, "id">) {
  return useQuery({
    queryKey: ["service-favicon", service.id],
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await fetch(pb.buildURL(`/api/services/${encodeURIComponent(service.id)}/favicon`), { headers: { Authorization: pb.authStore.token }, signal });
      if (!res.ok) throw new Error(`favicon: ${res.status}`);
      const blob = await res.blob();
      if (!blob.size) return "";
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    },
  });
}

/** A service's own icon on a plain tile, or its type's icon when it has none. */
export function ServiceIcon({ service, variant = "tile", className }: { service: Pick<Service, "id" | "type">; variant?: "tile" | "brand"; className?: string }) {
  const favicon = useServiceFavicon(service);
  const [broken, setBroken] = useState<string>();
  const src = favicon.data;
  const img = useRef<HTMLImageElement>(null);
  const { invert, onLoad } = useIconInvert(img, src || undefined);
  const Fallback = service.type === "private" ? Lock : service.type === "worker" ? Workflow : variant === "brand" ? Globe : Boxes;
  if (src && broken !== src) {
    return (
      <div className={cn("pixel-corners flex shrink-0 items-center justify-center border bg-card", className)}>
        <img ref={img} src={src} alt="" onLoad={onLoad} className={cn("size-3/5 object-contain", invert && "grayscale invert")} onError={() => setBroken(src)} />
      </div>
    );
  }
  return (
    <div className={cn("pixel-corners flex shrink-0 items-center justify-center", variant === "brand" ? "brand-gradient text-white" : "border bg-muted/30 text-muted-foreground", className)}>
      <Fallback className={variant === "brand" ? "size-5" : "size-4"} />
    </div>
  );
}
