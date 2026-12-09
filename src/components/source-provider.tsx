import type { ReactNode } from "react";
import { GitBranch } from "lucide-react";
import { GitHubMark } from "@/components/github-mark";
import { cn } from "@/lib/utils";

export type SourceProvider = "github" | "git";

/** The GitHub/Git choice as two cards, shared by creation and the service's build settings. */
export function SourceProviderCards({ value, onChange, githubDescription = "Browse repositories through the GitHub App.", gitDescription = "Clone any HTTPS or SSH repository." }: {
  value: SourceProvider;
  onChange: (value: SourceProvider) => void;
  githubDescription?: string;
  gitDescription?: string;
}) {
  return <div role="radiogroup" aria-label="Repository source" className="grid gap-2 sm:grid-cols-2">
    <ProviderCard selected={value === "github"} onSelect={() => onChange("github")} icon={<GitHubMark className="size-7" />} title="GitHub" description={githubDescription} />
    <ProviderCard selected={value === "git"} onSelect={() => onChange("git")} icon={<GitBranch className="size-6" />} title="Git" description={gitDescription} />
  </div>;
}

function ProviderCard({ selected, onSelect, icon, title, description }: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onSelect}
    className={cn("flex min-w-0 items-center gap-3 border p-3 text-left transition-colors hover:bg-muted/50", selected && "border-primary bg-primary/5")}
  >
    <span className="flex size-8 shrink-0 items-center justify-center">{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold">{title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{description}</span>
    </span>
  </button>;
}
