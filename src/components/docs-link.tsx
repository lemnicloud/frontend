import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

/** The user-docs page of a runtime or application: /docs/runtimes/<slug>/ or /docs/applications/<slug>/. */
export function runtimeDocsPath(runtime?: { slug?: string; application?: boolean }) {
  const slug = runtime?.slug;
  if (!slug) return undefined;
  return `${runtime.application ? "applications" : "runtimes"}/${slug}/`;
}

/** A contextual guide link that keeps the current console task open. */
export function DocsLink({ path, topic, className }: { path: string; topic: string; className?: string }) {
  return (
    <a href={`/docs/${path}`} target="_blank" rel="noopener noreferrer"
      aria-label={`${topic} docs (opens in a new tab)`}
      className={cn("ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-normal tracking-normal text-muted-foreground hover:text-foreground hover:underline underline-offset-4", className)}>
      docs <ExternalLink className="size-3" aria-hidden="true" />
    </a>
  );
}
