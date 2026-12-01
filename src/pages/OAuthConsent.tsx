import { useState } from "react";
import { useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { currentUser, pb } from "@/lib/pb";
import { Button } from "@/components/ui/button";

const levels = [
  { scope: "namespaces:read", label: "Read" },
  { scope: "namespaces:write", label: "Read + Write" },
  { scope: "namespaces:delete", label: "Read + Write + Delete" },
];
const identityLabels: Record<string, string> = { openid: "Your Angelbase identity", profile: "Your name and profile picture", email: "Your email address" };

type Request = {
  client_name: string;
  scopes: string[];
  resources: string[];
  choices?: { id: string; slug: string }[];
  can_approve: boolean;
  redirect_uri?: string;
  login_required?: boolean;
  auto_approve?: boolean;
};

export function OAuthConsent() {
  const { handle } = useParams({ strict: false }) as { handle: string };
  const path = "/api/oauth/consent/" + encodeURIComponent(handle);
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [level, setLevel] = useState(0);
  const request = useQuery({
    queryKey: ["oauth-consent", handle],
    queryFn: async () => {
      const request = await pb.send<Request>(path, { requestKey: null });
      if (request.auto_approve) {
        const result = await pb.send<{ redirect_uri: string }>(path, {
          method: "POST", body: { approve: true, scopes: request.scopes }, requestKey: null,
        });
        request.redirect_uri = result.redirect_uri;
      }
      if (request.redirect_uri) window.location.replace(request.redirect_uri);
      return request;
    },
    retry: false,
  });
  const decision = useMutation({
    mutationFn: async (approve: boolean) => {
      const info = request.data!;
      const scopes = info.resources.length ? levels.slice(0, level + 1).map((entry) => entry.scope) : info.scopes;
      const result = await pb.send<{ redirect_uri: string }>(path, {
        method: "POST",
        body: { approve, scopes, data: { all_namespaces: all, namespaces: selected } },
      });
      window.location.replace(result.redirect_uri);
    },
  });
  if (request.isPending || request.data?.redirect_uri) return <p role="status" className="mx-auto mt-16 max-w-lg px-4">Loading authorization request…</p>;
  if (request.isError) return <p role="alert" className="mx-auto mt-16 max-w-lg px-4">This authorization request is unavailable. Reopen it from the app.</p>;
  const info = request.data;
  if (info.login_required || !currentUser()) {
    const next = window.location.pathname + window.location.search;
    return (
      <main className="mx-auto mt-16 max-w-lg space-y-4 px-4">
        <h1 className="text-xl font-semibold">Sign in to connect {info.client_name}</h1>
        <Button asChild><a href={"/app/login?next=" + encodeURIComponent(next)}>Sign in</a></Button>
      </main>
    );
  }
  const resourceAccess = info.resources.length > 0;
  const eligible = levels.filter((_, index) => levels.slice(0, index + 1).every(({ scope }) => info.scopes.includes(scope)));
  return (
    <main className="mx-auto mt-10 w-full max-w-lg space-y-6 px-4 pb-10">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Connect {info.client_name}</h1>
        <p className="text-sm text-muted-foreground">{resourceAccess ? "Choose the namespaces and access this app can use." : "Choose whether to share your Angelbase identity with this app."}</p>
      </div>
      {resourceAccess ? (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Namespaces</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} />All namespaces, including ones I join later
            </label>
            <div className="max-h-44 space-y-2 overflow-y-auto">
              {info.choices?.map((namespace) => (
                <label key={namespace.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={all || selected.includes(namespace.id)} disabled={all} onChange={(event) => setSelected((old) => event.target.checked ? [...old, namespace.id] : old.filter((id) => id !== namespace.id))} />
                  {namespace.slug}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Access</legend>
            {eligible.map((entry, index) => (
              <label key={entry.scope} className="flex items-center gap-2 text-sm">
                <input type="radio" name="access" checked={level === index} onChange={() => setLevel(index)} />
                {entry.label}
              </label>
            ))}
          </fieldset>
        </>
      ) : (
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {info.scopes.filter((scope) => scope in identityLabels).map((scope) => <li key={scope}>{identityLabels[scope]}</li>)}
        </ul>
      )}
      {!info.can_approve && <p role="status" className="text-sm text-muted-foreground">This account needs approval before it can connect apps.</p>}
      {decision.isError && <p role="alert" className="text-sm text-destructive">Could not save this authorization. Check your selection or reopen the request.</p>}
      <div className="flex gap-2">
        <Button variant="outline" disabled={decision.isPending} onClick={() => decision.mutate(false)}>Deny</Button>
        <Button disabled={!info.can_approve || decision.isPending || (resourceAccess && (!eligible.length || (!all && !selected.length)))} onClick={() => decision.mutate(true)}>Allow access</Button>
      </div>
    </main>
  );
}
