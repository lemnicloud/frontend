import { useEffect, useRef, useState } from "react";
import { RepositorySource } from "@/components/git-credentials";
import { GitHubSource } from "@/components/github-source";
import { SourceProviderCards, type SourceProvider } from "@/components/source-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseRepo } from "@/lib/format";
import { useGitHubConnections, type GitHubSelection } from "@/lib/github";

/**
 * Where a new service's code comes from: a GitHub repository through the integration, or any
 * Git URL with a saved secret. New service and templates both use it.
 */
export function useRepositoryChoice(nsId?: string) {
  const [provider, setProviderState] = useState<SourceProvider>("git");
  const [githubSelection, setGithubSelection] = useState<GitHubSelection | null>(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [gitSecret, setGitSecret] = useState("");
  const [ref, setRefState] = useState("master");
  const [workDir, setWorkDir] = useState("");
  const providerTouched = useRef(false);
  const refTouched = useRef(false);
  const githubConnections = useGitHubConnections(nsId);
  const githubReady = !!githubConnections.data?.items.some((connection) => connection.live);

  // GitHub is the default when the integration is available and the namespace has a live
  // connection; otherwise plain Git is.
  useEffect(() => {
    if (providerTouched.current || refTouched.current || repoUrl.trim() || githubSelection || !githubConnections.data) return;
    setProviderState(githubConnections.data.available && githubConnections.data.items.some((c) => c.live) ? "github" : "git");
  }, [githubConnections.data]);
  useEffect(() => {
    if (provider === "github") setRefState("");
  }, [provider]);

  const repo = parseRepo(repoUrl);
  const problem = (() => {
    if (provider === "github" && !githubSelection) return "Choose a repository.";
    if (provider === "git" && !repo) return "Add a repository URL.";
    if (provider === "git" && repo?.hasCredentials) return "Take the username and password out of the URL.";
    if (provider === "git" && repo?.transport === "ssh" && !gitSecret) return "Choose an SSH key for the repository.";
    return "";
  })();
  const rootDir = workDir.trim().replace(/^\/+/, "");
  /** The service fields that say where its code comes from. */
  const fields = (): Record<string, unknown> =>
    provider === "github"
      ? { git_provider: "github", git_installation: githubSelection?.installation ?? "", git_repo_id: githubSelection?.repoId ?? "", ref: ref.trim(), auto_deploy: true, root_dir: rootDir }
      : { repo_url: repoUrl.trim(), git_secret: gitSecret, ref: ref.trim() || "master", root_dir: rootDir };

  return {
    provider,
    setProvider: (next: SourceProvider) => {
      providerTouched.current = true;
      setProviderState(next);
      if (next === "git" && !ref.trim()) setRefState("master");
    },
    githubSelection, setGithubSelection,
    githubConnections, githubReady,
    repoUrl, setRepoUrl, repo,
    gitSecret, setGitSecret,
    ref,
    setRef: (next: string) => { refTouched.current = true; setRefState(next); },
    workDir, setWorkDir,
    problem,
    fields,
    /** What the repository is called, for summaries. */
    label: provider === "github" ? githubSelection?.fullName ?? "" : repo ? `${repo.host}/${repo.path}` : "",
  };
}

export type RepositoryChoice = ReturnType<typeof useRepositoryChoice>;

/** The provider cards, then the repository with its branch and working directory. */
export function RepositoryPicker({ ns, nsId, choice, idPrefix = "" }: { ns: string; nsId?: string; choice: RepositoryChoice; idPrefix?: string }) {
  const { githubConnections, githubReady } = choice;
  return (
    <div className="flex flex-col gap-4">
      <SourceProviderCards
        value={choice.provider}
        onChange={choice.setProvider}
        githubDescription={githubConnections.isPending ? "Checking the GitHub connection…" : githubConnections.data && !githubConnections.data.available ? "Not available on this platform yet." : githubReady ? "Clone from GitHub repository." : "Connect it in Settings → Integrations."}
      />
      {choice.provider === "github" ? (
        <GitHubSource ns={ns} nsId={nsId} selection={choice.githubSelection} onSelection={choice.setGithubSelection} ref={choice.ref} onRefChange={choice.setRef} workDir={choice.workDir} onWorkDirChange={choice.setWorkDir} />
      ) : (
        <RepositorySource ns={ns} nsId={nsId} id={`${idPrefix}repo-url`} url={choice.repoUrl} onUrlChange={choice.setRepoUrl} secret={choice.gitSecret} onSecretChange={choice.setGitSecret} />
      )}
      {choice.provider === "git" && <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}ref`}>Branch or tag</Label>
          <Input id={`${idPrefix}ref`} className="font-mono" value={choice.ref} onChange={(e) => choice.setRef(e.target.value)} spellCheck={false} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}workdir`}>Working directory</Label>
          <Input id={`${idPrefix}workdir`} className="font-mono" placeholder="/" value={choice.workDir} onChange={(e) => choice.setWorkDir(e.target.value)} spellCheck={false} />
        </div>
      </div>}
    </div>
  );
}
