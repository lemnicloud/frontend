import { useQuery } from "@tanstack/react-query";
import { pb } from "@/lib/pb";

/** A GitHub App authorization for this namespace. Tokens are never returned. */
export type GitHubConnection = {
  id: string;
  account_login: string;
  account_type: string;
  avatar_url: string;
  live: boolean;
  revoked: boolean;
};

export type GitHubConnections = {
  available: boolean;
  install_url: string;
  /** Repositories and refs are writer-level reads; older responses omit this. */
  write?: boolean;
  items: GitHubConnection[];
};

export type GitHubRepository = {
  id: string;
  full_name: string;
  private: boolean;
  default_branch: string;
};

export type GitHubInstallation = {
  id: string;
  account_login: string;
  account_type: string;
  avatar_url: string;
  truncated: boolean;
  repositories: GitHubRepository[];
};

export type GitHubRepositories = { installations: GitHubInstallation[] };

export type GitHubRefs = {
  default_branch: string;
  branches: string[];
  tags: string[];
  truncated: boolean;
};

export type GitHubSelection = {
  installation: string;
  repoId: string;
  fullName: string;
  defaultBranch: string;
};

export function useGitHubConnections(nsId?: string) {
  return useQuery({
    queryKey: ["github-connections", nsId],
    enabled: !!nsId,
    queryFn: () => pb.send<GitHubConnections>(`/api/namespaces/${nsId}/github/connections`, {}),
    refetchOnWindowFocus: "always",
  });
}

export function useGitHubRepositories(nsId?: string, enabled = true) {
  return useQuery({
    queryKey: ["github-repositories", nsId],
    enabled: !!nsId && enabled,
    staleTime: 60_000,
    queryFn: () => pb.send<GitHubRepositories>(`/api/namespaces/${nsId}/github/repositories`, {}),
  });
}

export function useGitHubRefs(nsId?: string, repoId?: string, enabled = true) {
  return useQuery({
    queryKey: ["github-refs", nsId, repoId],
    enabled: !!nsId && !!repoId && enabled,
    staleTime: 60_000,
    queryFn: () => pb.send<GitHubRefs>(`/api/namespaces/${nsId}/github/repositories/${repoId}/refs`, {}),
  });
}
