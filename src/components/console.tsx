import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { formatCredits, formatCreditsTrimmed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DocsLink } from "@/components/docs-link";
import { IconTile } from "@/components/icon-tile";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A tiny three-pixel spark, used on page headers and empty states. */
function PixelSpark({ className }: { className?: string }) {
  return (
    <span className={cn("page-spark", className)} aria-hidden>
      <span />
      <span />
      <span />
    </span>
  );
}

/** Page title and supporting line, matching the login heading. */
export function PageHeader({ title, description, children, className, docs, docsTopic }: { title: ReactNode; description?: ReactNode; children?: ReactNode; className?: string; docs?: string; docsTopic?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0 flex-1">
        <PixelSpark className="mb-2" />
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-medium tracking-tight">
          {title}
          {docs && <DocsLink path={docs} topic={docsTopic ?? (typeof title === "string" ? title : "Docs")} className="ml-0" />}
        </h1>
        {description != null && description !== "" && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** A mono uppercase label for a section or figure. */
export function SectionLabel({ children, className, as: Tag = "p" }: { children: ReactNode; className?: string; as?: "p" | "h2" | "h3" }) {
  return <Tag className={cn("font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground", className)}>{children}</Tag>;
}

/** Dashed empty or first-run panel, with the landing IconTile. */
export function EmptyPanel({ icon, title, description, children, className }: { icon: LucideIcon; title: string; description?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-4 border border-dashed bg-card/50 px-6 py-16 text-center", className)}>
      <PixelSpark />
      <IconTile icon={icon} className="size-12 [&_svg]:size-5" />
      <div>
        <h2 className="text-base font-medium tracking-tight">{title}</h2>
        {description != null && description !== "" && <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** Keeps a short reason under a disabled action, so the faded button isn't mistaken for a bug. */
export function ActionHint({ hint, className, children }: { hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col items-end gap-1.5", className)}>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function dollars(amount: number, exact: boolean) {
  const body = exact ? formatCreditsTrimmed(Math.abs(amount)) : formatCredits(Math.abs(amount));
  return `${amount < 0 ? "-$" : "$"}${body}`;
}

/** Two-decimal money, with the exact figure in a tooltip. */
export function Money({ amount, className }: { amount: number; className?: string }) {
  const rounded = dollars(amount, false);
  const exact = dollars(amount, true);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn("inline-block font-mono tabular-nums", className)}>
          {rounded}
        </span>
      </TooltipTrigger>
      <TooltipContent>{exact}</TooltipContent>
    </Tooltip>
  );
}

/** A hostname on one mono line, with copy and an optional external link. */
export function HostLine({ host, href, label, className }: { host: string; href?: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(host);
      setCopied(true);
      toast.success("Copied");
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy");
    }
  }
  return (
    <div className={cn("flex min-w-0 items-center gap-1", className)}>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" title={host} className="min-w-0 flex-1 truncate font-mono text-xs hover:text-foreground hover:underline">
          {host}
        </a>
      ) : (
        <span title={host} className="min-w-0 flex-1 truncate font-mono text-xs">
          {host}
        </span>
      )}
      <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Copy ${label}`} onClick={copy}>
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      </Button>
      {href && (
        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" asChild>
          <a href={href} target="_blank" rel="noreferrer" aria-label={`Open ${label}`}>
            <ExternalLink className="size-3.5" />
          </a>
        </Button>
      )}
    </div>
  );
}

/** A quiet stand-in when a field has nothing to show. */
export function Unavailable({ className }: { className?: string }) {
  return (
    <span className={cn("text-muted-foreground/50", className)} aria-label="Not available">
      —
    </span>
  );
}
