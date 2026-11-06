import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { pb } from "@/lib/pb";

/**
 * Tells a user whose account isn't approved yet why they can't create anything. An
 * administrator approves accounts, so while this shows it re-reads the account every 30
 * seconds and goes away on its own once they have.
 */
export function ApprovalNotice() {
  const [approved, setApproved] = useState(() => !!pb.authStore.record?.approved);
  useEffect(() => pb.authStore.onChange((_, record) => setApproved(!!record?.approved)), []);
  useQuery({
    queryKey: ["auth-refresh"],
    enabled: !approved,
    refetchInterval: 30_000,
    retry: false,
    queryFn: () => pb.collection("users").authRefresh(),
  });
  if (approved) return null;
  return (
    <div role="status" className="flex items-start gap-3 border-b bg-muted/40 px-6 py-3 text-sm">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <span className="font-medium">Your account is waiting for approval.</span>{" "}
        <span className="text-muted-foreground">
          You can look around, but creating services, volumes, networks and namespaces, and deploying, become available once an administrator approves it.
        </span>
      </div>
    </div>
  );
}
