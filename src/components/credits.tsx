import { Link } from "@tanstack/react-router";
import { Coins } from "lucide-react";
import { formatCredits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A namespace's balance, what it spends an hour, and how long the balance lasts at that rate. */
export function useCredits(ns: string) {
  const namespace = useNamespace(ns);
  const usage = useNamespaceUsage(namespace.data?.id);
  const balance = namespace.data?.credits ?? 0;
  const perHour = usage.data?.used.credits_per_hour ?? 0;
  const hoursLeft = perHour > 0 ? Math.max(0, balance / perHour) : Infinity;
  const state: "ok" | "low" | "out" = balance < 0 ? "out" : hoursLeft < 24 ? "low" : "ok";
  return { loaded: namespace.isSuccess, balance, perHour, hoursLeft, state };
}

/** "about 3 days" */
export function formatRunway(hours: number) {
  if (hours < 1) return "under an hour";
  if (hours < 48) return `about ${Math.floor(hours)} hour${Math.floor(hours) === 1 ? "" : "s"}`;
  return `about ${Math.floor(hours / 24)} days`;
}

export const creditTone = { ok: "", low: "text-warning", out: "text-destructive" };

/** A dollar amount with the fractional part smaller and quieter. */
export function CreditFigure({ stored }: { stored: number }) {
  const negative = stored < 0;
  const text = formatCredits(Math.abs(stored));
  const dot = text.lastIndexOf(".");
  const whole = dot < 0 ? text : text.slice(0, dot);
  const frac = dot < 0 ? "" : text.slice(dot);
  return (
    <>
      {negative ? "-$" : "$"}
      {whole}
      {frac && <span className="text-[0.65em] font-normal text-muted-foreground">{frac}</span>}
    </>
  );
}

function dollars(stored: number, digits: 2 | 4 = 2) {
  return `${stored < 0 ? "-$" : "$"}${formatCredits(Math.abs(stored), digits)}`;
}

/** The balance in the top bar, on every page of a namespace. */
export function CreditBalance({ ns }: { ns: string }) {
  const c = useCredits(ns);
  if (!c.loaded) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="outline" size="sm" className={cn("gap-1.5 font-mono tabular-nums", creditTone[c.state])}>
          <Link to="/ns/$ns/settings" params={{ ns }}>
            <Coins />
            {dollars(c.balance)}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {c.state === "out"
          ? "Balance is below zero."
          : c.perHour > 0
            ? `${dollars(c.perHour)} an hour. Lasts ${formatRunway(c.hoursLeft)}.`
            : "Nothing running is charged right now."}
      </TooltipContent>
    </Tooltip>
  );
}
