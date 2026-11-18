import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

/** User-docs pages under /docs/runtimes/ and /docs/applications/. */
const RUNTIME_DOCS = new Set(["bun", "go", "node-24", "none", "php-8-apache", "python-3"]);
const APPLICATION_DOCS = new Set(["mariadb", "pocketbase", "pocketid", "postgresql", "vaultwarden", "wordpress"]);

/** A contextual guide path for a selected runtime or application, if a page exists. */
export function runtimeDocsPath(runtime?: { slug?: string; application?: boolean }) {
  const slug = runtime?.slug;
  if (!slug) return undefined;
  if (runtime.application) return APPLICATION_DOCS.has(slug) ? `applications/${slug}/` : undefined;
  return RUNTIME_DOCS.has(slug) ? `runtimes/${slug}/` : undefined;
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
