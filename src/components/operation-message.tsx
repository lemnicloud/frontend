import type { ReactNode } from "react";
import { type Service } from "@/lib/pb";
import { useOperationURL } from "@/hooks/use-operation-url";
import { serviceOperationLink } from "@/lib/operation-url";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Operation } from "@/components/service-operations";

export { serviceOperationLink } from "@/lib/operation-url";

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
  const { host, error } = useOperationURL(service.id, service);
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
                : error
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
