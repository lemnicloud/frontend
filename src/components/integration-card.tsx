import type { ReactNode } from "react";

/** The shared shell for Settings → Integrations provider cards. */
export function IntegrationCard({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return <section className="min-w-0 border bg-card" aria-labelledby={labelledBy}>{children}</section>;
}

export function IntegrationHeader({ id, icon, title, count, description, actions }: {
  id: string;
  icon: ReactNode;
  title: string;
  count?: ReactNode;
  description: ReactNode;
  actions?: ReactNode;
}) {
  return <div className="flex flex-wrap items-start justify-between gap-4 border-b p-4 sm:p-5">
    <div className="flex min-w-0 items-start gap-3">
      <span className="pixel-corners inline-flex size-9 shrink-0 items-center justify-center bg-muted" aria-hidden>{icon}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={id} className="text-sm font-medium">{title}</h2>
          {count}
        </div>
        <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
    {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
  </div>;
}

export function IntegrationCount({ children }: { children: ReactNode }) {
  return <span className="border px-1.5 py-0.5 text-xs text-muted-foreground">{children}</span>;
}

/** One connection, with the same icon, text and action rhythm in every provider card. */
export function IntegrationAccount({ icon, name, badges, detail, actions }: {
  icon: ReactNode;
  name: ReactNode;
  badges?: ReactNode;
  detail: ReactNode;
  actions?: ReactNode;
}) {
  return <li className="flex flex-wrap items-center gap-3 p-4 transition-colors hover:bg-muted/30 sm:px-5">
    <span className="pixel-corners flex size-9 shrink-0 items-center justify-center overflow-hidden bg-muted" aria-hidden>{icon}</span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="break-all text-sm font-medium">{name}</span>
        {badges}
      </div>
      <div className="mt-0.5 min-w-0 text-xs text-muted-foreground">{detail}</div>
    </div>
    {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
  </li>;
}
