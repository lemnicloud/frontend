import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Mail, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { pb } from "@/lib/pb";

/**
 * Shown until the account can create things. Confirming the verification email does that.
 * An administrator can turn access off afterwards, and this stays until they turn it on.
 * While it shows, the account is re-read every 30 seconds.
 */
export function ApprovalNotice() {
  const [record, setRecord] = useState(() => pb.authStore.record);
  useEffect(() => pb.authStore.onChange((_, next) => setRecord(next)), []);
  const approved = !!record?.approved;
  const verified = !!record?.verified;
  useQuery({
    queryKey: ["auth-refresh"],
    enabled: !approved,
    refetchInterval: 30_000,
    retry: false,
    queryFn: () => pb.collection("users").authRefresh(),
  });
  const resend = useMutation({
    mutationFn: () => pb.collection("users").requestVerification(String(record?.email ?? "")),
    onSuccess: () => toast.success("Check your inbox. You can send it again after a couple of minutes."),
    onError: (e: any) => toast.error(e?.response?.message ?? e?.message ?? "Couldn't send the verification email."),
  });
  if (approved || !record) return null;
  if (verified) {
    return (
      <div role="status" className="flex items-start gap-3 border-b bg-muted/40 px-6 py-3 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div>
          <span className="font-medium">This account is disabled.</span>{" "}
          <span className="text-muted-foreground">You can look around, but creating or deploying waits until an administrator turns access back on.</span>
        </div>
      </div>
    );
  }
  return (
    <div role="status" className="flex items-start gap-3 border-b bg-muted/40 px-6 py-3 text-sm">
      <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <span className="font-medium">Verify your email to create and deploy.</span>{" "}
        <span className="text-muted-foreground">You can look around until then. The link is in your inbox.</span>{" "}
        <button type="button" className="font-medium text-foreground underline-offset-4 hover:underline disabled:opacity-50" disabled={resend.isPending || !record.email} onClick={() => resend.mutate()}>
          {resend.isPending ? "Sending..." : "Send the email again"}
        </button>
      </div>
    </div>
  );
}
