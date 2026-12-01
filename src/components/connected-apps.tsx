import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { pb } from "@/lib/pb";

const path = "/api/account/connected-apps";
const labels: Record<string, string> = { read: "Read", write: "Read + Write", delete: "Read + Write + Delete" };
type Session = { id: string; created: string; last_used_at: string };
type Connection = {
  id: string;
  name: string;
  disabled: boolean;
  resources: string[];
  scopes: string[];
  level?: string;
  all_namespaces?: boolean;
  namespaces?: string[];
  sessions: Session[] | null;
};

function date(value: string) {
  return new Date(value.replace(" ", "T")).toLocaleString();
}

export function ConnectedApps() {
  const queryClient = useQueryClient();
  const connections = useQuery({
    queryKey: ["connected-apps"],
    queryFn: () => pb.send<Connection[]>(path, { requestKey: null }),
  });
  const revoke = useMutation({
    mutationFn: (target: string) => pb.send(path + "/" + target, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["connected-apps"] }),
  });
  return (
    <section className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 className="font-medium">Connected Apps</h2>
        <p className="mt-1 text-sm text-muted-foreground">Apps using your Angelbase identity or namespace permissions.</p>
      </div>
      <div className="min-w-0 space-y-3">
        {connections.isPending && <p role="status" className="text-sm text-muted-foreground">Loading connections…</p>}
        {connections.isError && <p role="alert" className="text-sm text-destructive">Could not load connected apps.</p>}
        {connections.data?.length === 0 && <p className="text-sm text-muted-foreground">No connected apps.</p>}
        {connections.data?.map((app) => (
          <article key={app.id} className="space-y-2 rounded-md border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words text-sm font-medium">{app.name}{app.disabled ? " (disabled)" : ""}</h3>
                <p className="text-sm text-muted-foreground">
                  {app.level ? [app.resources.map((resource) => resource.toUpperCase()).join(", "), labels[app.level], app.all_namespaces ? "All namespaces" : app.namespaces?.join(", ")].filter(Boolean).join(" · ") : "Sign in with Angelbase"}
                </p>
              </div>
              <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => {
                if (window.confirm("Revoke this app and all its Angelbase sessions?")) revoke.mutate(app.id);
              }}>Revoke</Button>
            </div>
            {!!app.sessions?.length && (
              <details className="text-sm">
                <summary className="cursor-pointer">{app.sessions.length} {app.sessions.length === 1 ? "session" : "sessions"}</summary>
                <ul className="mt-2 space-y-2">
                  {app.sessions.map((session) => (
                    <li key={session.id} className="flex items-center justify-between gap-3">
                      <span className="text-xs text-muted-foreground">Connected {date(session.created)} · Last used {date(session.last_used_at)}</span>
                      <Button variant="ghost" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(app.id + "/sessions/" + session.id)}>End session</Button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        ))}
        {revoke.isError && <p role="alert" className="text-sm text-destructive">Could not revoke access. Try again.</p>}
      </div>
    </section>
  );
}
