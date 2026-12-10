import { useRef, type ReactNode } from "react";
import { GitBranch } from "lucide-react";
import { GitHubMark } from "@/components/github-mark";
import { cn } from "@/lib/utils";

export type SourceProvider = "github" | "git";

const providers: SourceProvider[] = ["github", "git"];

/** The GitHub/Git choice as two cards, shared by creation and the service's build settings. */
export function SourceProviderCards({ value, onChange, githubDescription = "Clone from GitHub repository.", gitDescription = "Clone any HTTPS or SSH repository." }: {
  value: SourceProvider;
  onChange: (value: SourceProvider) => void;
  githubDescription?: string;
  gitDescription?: string;
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const descriptions = { github: githubDescription, git: gitDescription };
  // Radiogroup keyboard pattern: one tab stop on the checked card, arrows move and select.
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const current = providers.indexOf(value);
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    const next = providers[(current + delta + providers.length) % providers.length];
    onChange(next);
    buttons.current[providers.indexOf(next)]?.focus();
  };
  return <div role="radiogroup" aria-label="Repository source" className="grid gap-2 sm:grid-cols-2" onKeyDown={onKeyDown}>
    {providers.map((provider, index) => (
      <ProviderCard
        key={provider}
        ref={(el) => { buttons.current[index] = el; }}
        selected={value === provider}
        onSelect={() => onChange(provider)}
        icon={provider === "github" ? <GitHubMark className="size-7" /> : <GitBranch className="size-6" />}
        title={provider === "github" ? "GitHub" : "Git"}
        description={descriptions[provider]}
      />
    ))}
  </div>;
}

const ProviderCard = ({ selected, onSelect, icon, title, description, ref }: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  description: string;
  ref?: React.Ref<HTMLButtonElement>;
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    tabIndex={selected ? 0 : -1}
    ref={ref}
    onClick={onSelect}
    className={cn("flex min-w-0 items-center gap-3 border p-3 text-left transition-colors hover:bg-muted/50", selected && "border-primary bg-primary/5")}
  >
    <span className="flex size-8 shrink-0 items-center justify-center">{icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold">{title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{description}</span>
    </span>
  </button>
);
