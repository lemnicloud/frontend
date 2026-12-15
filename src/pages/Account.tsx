import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Account } from "@/lib/pb";
import { formatCredits } from "@/lib/format";
import { fileURL, PicturePicker, useAccount } from "@/components/mark";
import { ActionHint, PageHeader, SectionLabel } from "@/components/console";
import { AccountAPIKeys } from "@/components/api-keys";
import { ConnectedApps } from "@/components/connected-apps";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** UTC first, then the zones this browser knows. A saved zone it doesn't know stays selectable. */
function timezoneOptions(current: string) {
  const zones = Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "UTC" && zone !== current);
  return current === "UTC" ? ["UTC", ...zones] : ["UTC", current, ...zones];
}

export function AccountPage() {
  const user = useAccount();
  const [name, setName] = useState(user?.name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removed, setRemoved] = useState(false);
  const [timezone, setTimezone] = useState(user?.timezone || "UTC");
  const save = useMutation({
    mutationFn: () => {
      const fullName = name.trim();
      const body: Record<string, unknown> = { name: fullName, timezone };
      if (file) body.avatar = file;
      else if (removed) body.avatar = null;
      return pb.collection("users").update<Account>(user!.id, body);
    },
    onSuccess: (record) => {
      pb.authStore.save(pb.authStore.token, record);
      setFile(null);
      setRemoved(false);
      setName(record.name ?? "");
      toast.success("Profile saved");
    },
    onError: (e: any) => toast.error(e?.response?.data?.name?.message ?? e?.response?.data?.avatar?.message ?? e?.response?.data?.timezone?.message ?? e?.response?.message ?? e.message),
  });
  if (!user) return null;
  return (
    <div className="flex w-full flex-col gap-10 p-6">
      <PageHeader title="Profile" description="Your name, picture, and time zone. Your handle is your personal namespace." />
      <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        <div>
          <SectionLabel as="h2">Account</SectionLabel>
          <p className="mt-1 text-sm text-muted-foreground">This picture is also used for your personal namespace.</p>
        </div>
        <Card>
          <CardContent>
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                save.mutate();
              }}
            >
              <PicturePicker
                src={fileURL(user, user.avatar)}
                label={name || user.handle}
                letters={2}
                file={file}
                removed={removed}
                disabled={save.isPending}
                className="size-16 text-lg"
                onPick={(picked) => {
                  setFile(picked);
                  setRemoved(false);
                }}
                onClear={() => {
                  setFile(null);
                  setRemoved(true);
                }}
              />
              <div className="grid gap-1.5">
                <Label htmlFor="account-name">Name</Label>
                <Input id="account-name" autoComplete="name" required maxLength={255} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="account-timezone">Time zone</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger id="account-timezone" className="w-full sm:w-80"><SelectValue /></SelectTrigger>
                  <SelectContent>{timezoneOptions(timezone).map((zone) => <SelectItem key={zone} value={zone}>{zone.replaceAll("_", " ")}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Used for times in Logs & Monitoring.</p>
              </div>
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-8 gap-y-3 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="truncate">{user.email}</dd>
                <dt className="text-muted-foreground">Handle</dt>
                <dd className="font-mono">@{user.handle}</dd>
              </dl>
              <ActionHint hint={!name.trim() && !save.isPending ? "Enter a name first" : undefined} className="items-start">
                <Button type="submit" disabled={save.isPending || !name.trim()}>
                  {save.isPending && <Loader2 className="animate-spin" />}
                  Save
                </Button>
              </ActionHint>
            </form>
          </CardContent>
        </Card>
      </section>
      <CreditsSection user={user} />
      <ConnectedApps />
      <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        <div>
          <SectionLabel as="h2">API keys</SectionLabel>
          <p className="mt-1 text-sm text-muted-foreground">Use your namespaces from the CLI and your own scripts. For CI, use a namespace key from its Secrets page.</p>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <AccountAPIKeys canCreate={!!user.approved} />
        </div>
      </section>
    </div>
  );
}

function CreditsSection({ user }: { user: Account }) {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const redeem = useMutation({
    mutationFn: () => pb.send<{ credits: number }>("/api/credits/redeem", { method: "POST", body: { code: code.trim() } }),
    onSuccess: (result) => {
      setCode("");
      void qc.invalidateQueries({ queryKey: ["namespace"] });
      void qc.invalidateQueries({ queryKey: ["namespaces"] });
      toast.success(`Added $${formatCredits(result.credits)} to your personal namespace.`);
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  return (
    <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <SectionLabel as="h2">Credits</SectionLabel>
        <p className="mt-1 text-sm text-muted-foreground">A redeem code adds credit to your personal namespace.</p>
      </div>
      <Card>
        <CardContent>
          {user.approved ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!code.trim()) return;
                redeem.mutate();
              }}
            >
              <div className="grid gap-1.5">
                <Label htmlFor="redeem-code">Redeem code</Label>
                <Input id="redeem-code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={32} autoComplete="off" className="font-mono sm:max-w-xs" placeholder="Enter a code" />
                <p className="text-xs leading-relaxed text-muted-foreground">Enter a code, then add it to your personal namespace balance.</p>
              </div>
              <ActionHint hint={!code.trim() && !redeem.isPending ? "Enter a code first" : undefined} className="items-start">
                <Button type="submit" disabled={redeem.isPending || !code.trim()}>
                  {redeem.isPending && <Loader2 className="animate-spin" />}
                  Add credits
                </Button>
              </ActionHint>
            </form>
          ) : user.pending_code ? (
            <p className="text-sm text-muted-foreground">The redeem code {user.pending_code} is applied when you confirm your email.</p>
          ) : (
            <p className="text-sm text-muted-foreground">You can add a redeem code after you confirm your email.</p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
