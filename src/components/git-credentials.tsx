import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Fingerprint, GitBranch, KeyRound, Plus, UserRound } from "lucide-react";
import { pb, type Secret, type SecretKind } from "@/lib/pb";
import { parseRepo, switchRepoTransport } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SecretComposer, SecretReveal, useS3Credentials } from "@/pages/Secrets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const NONE = "none";

type Created = Secret & { secret?: string };
type Transport = "https" | "ssh";

/** The namespace's secrets, without values. */
export function useSecrets(nsId?: string) {
  return useQuery({ queryKey: ["secrets", nsId], enabled: !!nsId, queryFn: () => pb.send<Secret[]>(`/api/namespaces/${nsId}/secrets`, {}) });
}

const placeholders: Record<Transport, string> = {
  https: "https://github.com/owner/repo.git",
  ssh: "git@github.com:owner/repo.git",
};

/**
 * A repository URL and the secret its checkouts sign in with. The HTTPS and SSH switch
 * rewrites a URL to the other form, and the credentials follow whichever is chosen.
 */
export function RepositorySource({ ns, nsId, url, onUrlChange, secret, onSecretChange, large, id = "repo-url", urlLocked }: {
  ns: string;
  nsId?: string;
  url: string;
  onUrlChange: (url: string) => void;
  secret: string;
  onSecretChange: (secret: string) => void;
  large?: boolean;
  id?: string;
  /** Why the repository can't change, shown under it. Its credentials still can. */
  urlLocked?: string;
}) {
  const repo = parseRepo(url);
  const [mode, setMode] = useState<Transport>(repo?.transport ?? "https");
  // A typed or pasted URL decides the transport.
  useEffect(() => {
    if (repo) setMode(repo.transport);
  }, [repo?.transport]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchTo = (next: Transport) => {
    if (next === mode) return;
    setMode(next);
    if (repo && !repo.hasCredentials) onUrlChange(switchRepoTransport(repo));
  };
  const typed = url.trim() !== "";

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>Repository</Label>
          <div role="radiogroup" aria-label="Protocol" className="inline-flex h-7 shrink-0 border p-0.5">
            {(["https", "ssh"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={mode === t}
                onClick={() => switchTo(t)}
                disabled={!!urlLocked}
                className={cn("px-2.5 font-mono text-[11px] transition-colors", mode === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {t === "https" ? "HTTPS" : "SSH"}
              </button>
            ))}
          </div>
        </div>
        <div className="relative min-w-0">
          <GitBranch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={id}
            className={cn("pl-9 font-mono", large && "h-11")}
            placeholder={placeholders[mode]}
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            readOnly={!!urlLocked}
            aria-invalid={typed && (!repo || repo.hasCredentials)}
            spellCheck={false}
            autoComplete="off"
          />
        </div>
        {urlLocked ? (
          <p className="text-xs text-muted-foreground">{urlLocked}</p>
        ) : repo?.hasCredentials ? (
          <p className="text-sm text-destructive">Take the username and password out of the URL, and choose them under Credentials instead.</p>
        ) : repo ? (
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"><Check className="size-3.5 shrink-0 text-success" /><span className="truncate">{repo.host}</span><span className="truncate font-mono text-foreground">{repo.path}</span></p>
        ) : typed ? (
          <p className="text-sm text-destructive">{mode === "ssh" ? "Enter an SSH address like git@github.com:owner/repo.git." : "Enter an https:// URL that points to a repository."}</p>
        ) : null}
      </div>
      <GitCredentials ns={ns} nsId={nsId} transport={mode} value={secret} onChange={onSecretChange} id={`${id}-credentials`} />
    </div>
  );
}

/**
 * Which secret a checkout signs in with. An https repository may be public, so it can go
 * without one; an SSH repository needs a key. Writers can add one here without leaving.
 */
export function GitCredentials({ ns, nsId, transport, value, onChange, id = "git-credentials" }: {
  ns: string;
  nsId?: string;
  transport: Transport;
  value: string;
  onChange: (secret: string) => void;
  id?: string;
}) {
  const qc = useQueryClient();
  const secrets = useSecrets(nsId);
  const { canManage } = useS3Credentials(nsId);
  const kind: SecretKind = transport === "ssh" ? "git_ssh" : "git_https";
  const options = (secrets.data ?? []).filter((s) => s.kind === kind);
  const selected = options.find((s) => s.id === value);
  const [composing, setComposing] = useState(false);
  const [revealed, setRevealed] = useState<Created | null>(null);
  const optional = transport === "https";
  // A secret of the other kind, or one that's gone, doesn't carry over.
  useEffect(() => {
    if (secrets.data && value && !options.some((s) => s.id === value)) onChange("");
  }, [secrets.data, value, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const empty = !!secrets.data && options.length === 0;

  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>Credentials</Label>
        <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind }} target="_blank" className="text-xs text-muted-foreground hover:text-foreground hover:underline">Manage secrets</Link>
      </div>
      <div className="flex min-w-0 gap-2">
        {empty && !optional ? (
          <div className="flex h-9 min-w-0 flex-1 items-center border border-dashed px-3 text-sm text-muted-foreground">No SSH keys yet</div>
        ) : (
          <Select value={selected ? selected.id : optional ? NONE : ""} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={!secrets.data}>
            <SelectTrigger id={id} className="min-w-0 flex-1">
              <SelectValue placeholder={secrets.data ? "Choose an SSH key" : "Loading…"} />
            </SelectTrigger>
            <SelectContent>
              {optional && <SelectItem value={NONE}>None</SelectItem>}
              {options.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <KeyRound className="text-muted-foreground" />
                  <span>{s.name}</span>
                  {(s.username || s.fingerprint) && <span className="truncate font-mono text-xs text-muted-foreground">{s.username || s.fingerprint.replace(/^SHA256:/, "").slice(0, 12)}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {canManage && (
          <Button type="button" variant={empty && !optional ? "default" : "outline"} className="shrink-0" disabled={!nsId} onClick={() => setComposing(true)}>
            <Plus />{transport === "ssh" ? "New key" : "New"}
          </Button>
        )}
      </div>
      {selected ? (
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {transport === "ssh"
            ? <><Fingerprint className="size-3.5 shrink-0" /><span className="truncate font-mono">{selected.fingerprint}</span></>
            : <><UserRound className="size-3.5 shrink-0" /><span className="truncate">{selected.username ? <>Signs in as <span className="font-mono">{selected.username}</span></> : "Signs in with a token"}</span></>}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {transport === "ssh"
            ? options.length ? "Choose the key added to this repository." : canManage ? "Generate a key, then add its public key to the repository." : "Ask a namespace member to add an SSH key."
            : canManage ? "For a private repository, choose or add a username and token." : "Choose credentials if the repository is private."}
        </p>
      )}
      {composing && nsId && (
        <SecretComposer
          nsId={nsId}
          kinds={[kind]}
          initial={{ kind }}
          onClose={() => setComposing(false)}
          onDone={(created) => {
            setComposing(false);
            // Selected before the list refreshes; the list then includes it.
            qc.setQueryData<Secret[]>(["secrets", nsId], (old) => [...(old ?? []), created]);
            onChange(created.id);
            void qc.invalidateQueries({ queryKey: ["secrets", nsId] });
            if (created.kind === "git_ssh") setRevealed(created);
          }}
        />
      )}
      <SecretReveal created={revealed} endpoints={[]} onDone={() => setRevealed(null)} />
    </div>
  );
}
