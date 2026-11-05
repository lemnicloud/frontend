import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { pb, type Account } from "@/lib/pb";
import { fileURL, PicturePicker, useAccount } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccountPage() {
  const user = useAccount();
  const [name, setName] = useState(user?.name ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removed, setRemoved] = useState(false);
  const save = useMutation({
    mutationFn: () => {
      const fullName = name.trim();
      const body: Record<string, unknown> = { name: fullName };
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
    onError: (e: any) => toast.error(e?.response?.data?.name?.message ?? e?.response?.data?.avatar?.message ?? e?.response?.message ?? e.message),
  });
  if (!user) return null;
  return (
    <div className="flex w-full flex-col gap-10 p-6">
      <div>
        <h1 className="text-2xl">Profile</h1>
        <p className="mt-1 text-muted-foreground">Your name and picture. Your handle is your personal namespace.</p>
      </div>
      <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        <div>
          <h2 className="font-medium">Account</h2>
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
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-8 gap-y-3 text-sm">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="truncate">{user.email}</dd>
                <dt className="text-muted-foreground">Handle</dt>
                <dd className="font-mono">@{user.handle}</dd>
              </dl>
              <div>
                <Button type="submit" disabled={save.isPending || !name.trim()}>
                  {save.isPending && <Loader2 className="animate-spin" />}
                  Save
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
