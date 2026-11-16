import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  pb,
  serviceHost,
  type Namespace,
  type PlatformInfo,
  type Service,
} from "@/lib/pb";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Operation } from "@/components/service-operations";

export function serviceOperationLink(host: string, path?: string) {
  if (!host || !path || !path.startsWith("/") || path.length > 2048)
    return undefined;
  try {
    const decoded = decodeURIComponent(path);
    if (decoded.startsWith("//") || /[\\\s\x00-\x1f\x7f]/.test(decoded))
      return undefined;
    const origin = new URL(`https://${host}`);
    if (
      origin.host !== host ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash ||
      origin.username ||
      origin.password
    )
      return undefined;
    const url = new URL(path, origin);
    return url.origin === origin.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function OperationMessage({
  service,
  operation,
  available,
  reason,
  renderFooter,
  onContinue,
}: {
  service: Service;
  operation: Operation;
  available: boolean;
  reason: string;
  renderFooter?: (button: ReactNode) => ReactNode;
  onContinue?: () => void;
}) {
  const namespace = useQuery({
    queryKey: ["operation-namespace", service.namespace],
    enabled: !!service.namespace,
    queryFn: () =>
      pb.collection("namespaces").getOne<Namespace>(service.namespace),
    staleTime: 60_000,
    retry: false,
  });
  const info = useQuery({
    queryKey: ["info"],
    queryFn: () => pb.send<PlatformInfo>("/api/platform/info", {}),
    staleTime: 30_000,
    retry: false,
  });
  const host = serviceHost(
    service,
    namespace.data?.slug,
    info.data?.services_domain,
  );
  const href = serviceOperationLink(host, operation.link?.path);
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{operation.title}</CardTitle>
          {operation.description && (
            <CardDescription className="whitespace-pre-line">
              {operation.description}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className="grid gap-4">
          {href ? (
            <p className="break-all border bg-muted/20 px-3 py-2 font-mono text-sm">
              {href}
            </p>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {service.type !== "web"
                ? "This service has no public web address."
                : namespace.isError || info.isError
                  ? "The public address could not be loaded. Refresh to try again."
                  : "The public address is not available yet."}
            </p>
          )}
          <div>
            {available && href ? (
              <Button asChild>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {operation.link?.label}
                </a>
              </Button>
            ) : (
              <Button disabled>
                {operation.link?.label || "Open application"}
              </Button>
            )}
          </div>
          {!available && (
            <p role="status" className="text-sm text-muted-foreground">
              {reason}
            </p>
          )}
          {onContinue && (
            <p className="text-xs text-muted-foreground">
              Continue acknowledges these instructions. Complete setup in the
              application.
            </p>
          )}
        </CardContent>
      </Card>
      {renderFooter?.(
        <Button
          type="button"
          disabled={!available || !href}
          onClick={onContinue}
        >
          Continue
        </Button>,
      )}
    </>
  );
}
