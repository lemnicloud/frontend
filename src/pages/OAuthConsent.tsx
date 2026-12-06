import { useState, type ReactNode } from "react";
import { useParams } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Boxes, Fingerprint, Globe2, Loader2, Plug2, ShieldAlert, ShieldCheck } from "lucide-react";
import { currentUser, pb } from "@/lib/pb";
import { Logo } from "@/components/logo";
import { NightSky } from "@/components/night-sky";
import { Button } from "@/components/ui/button";

const levels = [
  { scope: "namespaces:read", label: "Read", detail: "View resources, deployments, and logs." },
  { scope: "namespaces:write", label: "Read + Write", detail: "Also create resources, make changes, and deploy." },
  { scope: "namespaces:delete", label: "Read + Write + Delete", detail: "Also remove resources from your namespaces." },
];
const identityLabels: Record<string, string> = { openid: "Your Angelbase identity", profile: "Your name and profile picture", email: "Your email address" };

const choiceClass = "flex min-h-11 cursor-pointer items-center gap-3 border border-border bg-background px-3 py-2.5 text-sm transition-colors hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/7 has-disabled:cursor-default has-disabled:opacity-65";
const inputClass = "size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function ConsentShell({ account, children }: { account?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/50 px-4 py-6 sm:px-8 sm:py-12">
      <div className="mx-auto grid w-full max-w-5xl border border-border bg-card shadow-xl shadow-sidebar/8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="relative isolate flex min-w-0 flex-col justify-between gap-6 overflow-hidden bg-sidebar p-5 text-sidebar-foreground sm:p-7 lg:min-h-74">
          <NightSky />
          <div className="relative z-10 flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <Logo className="h-6 w-auto shrink-0" />
            angelbase
          </div>
          {account && (
            <div className="relative z-10 min-w-0 space-y-1 border-l-2 border-sidebar-primary bg-sidebar/85 px-3 py-2 text-sm">
              <p className="text-xs text-sidebar-muted">Signed in as</p>
              <p className="break-all font-medium">{account}</p>
            </div>
          )}
        </aside>
        <div className="min-w-0 p-5 sm:p-8 lg:p-9">{children}</div>
      </div>
    </main>
  );
}

type Request = {
  client_name: string;
  /** The operator has checked that this request's callback belongs to the named app. */
  verified?: boolean;
  /** Where the app receives access. */
  redirect_host?: string;
  scopes: string[];
  resources: string[];
  choices?: { id: string; slug: string }[];
  can_approve: boolean;
  redirect_uri?: string;
  login_required?: boolean;
  auto_approve?: boolean;
};

const loopbackHosts = ["127.0.0.1", "localhost", "::1", "[::1]"];

/** Where access goes, said for a person: a site, or an app on this computer. */
function destination(host?: string) {
  if (!host) return "an address Angelbase hasn’t checked";
  return loopbackHosts.includes(host) ? "an app on this computer" : host;
}

/** Verified apps get a quiet line; others a warning to read before allowing access. */
function ClientTrust({ info }: { info: Request }) {
  const to = destination(info.redirect_host);
  if (info.verified) {
    return <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><BadgeCheck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />Verified app · access goes to <span className="font-mono text-foreground">{to}</span></p>;
  }
  return (
    <div role="note" className="flex items-start gap-3 border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">Unverified app</p>
        <p className="text-xs leading-relaxed text-muted-foreground">Angelbase hasn’t verified this app, so its name could be made up. Access goes to <span className="font-mono break-all text-foreground">{to}</span>. Allow it only if you started this connection yourself and recognise that address.</p>
      </div>
    </div>
  );
}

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
  if (request.isPending || request.data?.redirect_uri) {
    return <ConsentShell><p role="status" className="flex items-center gap-3 text-sm text-muted-foreground"><Loader2 className="size-4 motion-safe:animate-spin" />Loading authorization request…</p></ConsentShell>;
  }
  if (request.isError) {
    return (
      <ConsentShell>
        <div role="alert" className="space-y-2">
          <h1 className="text-2xl font-semibold">Authorization request unavailable</h1>
          <p className="text-sm text-muted-foreground">Return to the app and start the connection again.</p>
        </div>
      </ConsentShell>
    );
  }
  const info = request.data;
  const user = currentUser();
  if (info.login_required || !user) {
    const next = window.location.pathname + window.location.search;
    return (
      <ConsentShell>
        <h1 className="text-2xl font-semibold [overflow-wrap:anywhere] sm:text-3xl">Sign in to connect {info.client_name}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Sign in to Angelbase to review this request.</p>
        {info.verified === false && <div className="mt-4"><ClientTrust info={info} /></div>}
        <Button className="mt-6" asChild><a href={"/app/login?next=" + encodeURIComponent(next)}>Sign in <ArrowRight /></a></Button>
      </ConsentShell>
    );
  }
  const resourceAccess = info.resources.length > 0;
  const eligible = levels.filter((_, index) => levels.slice(0, index + 1).every(({ scope }) => info.scopes.includes(scope)));
  const needsNamespace = resourceAccess && !all && selected.length === 0;
  const canAllow = info.can_approve && (!resourceAccess || (!needsNamespace && eligible.length > 0));
  return (
    <ConsentShell account={user.email || user.handle}>
      <header className="flex items-start gap-4 border-b border-border pb-6">
        <div className="grid size-11 shrink-0 place-items-center border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
          {resourceAccess ? <Plug2 className="size-5" /> : <Fingerprint className="size-5" />}
        </div>
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">Connect <span className="text-primary">{info.client_name}</span></h1>
          <p className="text-sm text-muted-foreground">{resourceAccess ? "Choose which namespaces this app can use and what it can do in them." : "This app is requesting the following information from your Angelbase account."}</p>
          {info.verified !== undefined && <ClientTrust info={info} />}
        </div>
      </header>
      {resourceAccess ? (
        <div className="grid gap-6 py-6 sm:grid-cols-2">
          <fieldset className="min-w-0 space-y-2" disabled={decision.isPending}>
            <legend className="mb-3 flex items-center gap-2 text-sm font-semibold"><Boxes className="size-4 text-primary" aria-hidden="true" />Namespaces</legend>
            <label className={choiceClass}>
              <input type="checkbox" className={inputClass} checked={all} onChange={(event) => setAll(event.target.checked)} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">All namespaces</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">Includes namespaces you join later.</span>
              </span>
              <Globe2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </label>
            {!!info.choices?.length && (
              <div className="-mx-0.5 max-h-48 space-y-2 overflow-y-auto p-0.5">
                {info.choices.map((namespace) => (
                  <label key={namespace.id} className={choiceClass}>
                    <input type="checkbox" className={inputClass} checked={all || selected.includes(namespace.id)} disabled={all} onChange={(event) => setSelected((old) => event.target.checked ? [...old, namespace.id] : old.filter((id) => id !== namespace.id))} />
                    <span className="break-all font-mono text-xs">{namespace.slug}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset className="min-w-0 space-y-2" disabled={decision.isPending}>
            <legend className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-primary" aria-hidden="true" />Access level</legend>
            {eligible.map((entry, index) => (
              <label key={entry.scope} className={choiceClass}>
                <input type="radio" className={inputClass} name="access" checked={level === index} onChange={() => setLevel(index)} />
                <span className="min-w-0">
                  <span className="block font-medium">{entry.label}</span>
                  <span className="block text-xs leading-relaxed text-muted-foreground">{entry.detail}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>
      ) : (
        <ul className="space-y-2 py-6 text-sm">
          {info.scopes.filter((scope) => scope in identityLabels).map((scope) => <li key={scope} className="flex items-center gap-3 border border-border px-3 py-3"><Fingerprint className="size-4 shrink-0 text-primary" aria-hidden="true" />{identityLabels[scope]}</li>)}
        </ul>
      )}
      <footer className="space-y-3 border-t border-border pt-4">
        {!info.can_approve && <p role="status" className="text-sm text-muted-foreground">This account needs approval before it can connect apps.</p>}
        {decision.isError && <p role="alert" className="text-sm text-destructive">Could not save this authorization. Check your selection or reopen the request.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{needsNamespace ? "Choose a namespace to continue." : "Manage access later in Profile → Connected Apps."}</p>
          <div className="flex items-center gap-2">
            <Button variant="outline" disabled={decision.isPending} onClick={() => decision.mutate(false)}>Deny</Button>
            <Button disabled={!canAllow || decision.isPending} onClick={() => decision.mutate(true)}>
              Allow access {decision.isPending && decision.variables ? <Loader2 className="motion-safe:animate-spin" /> : <ArrowRight />}
            </Button>
          </div>
        </div>
      </footer>
    </ConsentShell>
  );
}
