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
  const storagePerHour = usage.data?.used.storage_credits_per_hour ?? 0;
  const hoursLeft = perHour > 0 ? Math.max(0, balance / perHour) : Infinity;
  const state: "ok" | "low" | "out" = balance < 0 ? "out" : hoursLeft < 24 ? "low" : "ok";
  return { loaded: namespace.isSuccess, balance, perHour, storagePerHour, hoursLeft, state };
}

/** "about 3 days" */
export function formatRunway(hours: number) {
  if (hours < 1) return "under an hour";
  if (hours < 48) return `about ${Math.floor(hours)} hour${Math.floor(hours) === 1 ? "" : "s"}`;
  return `about ${Math.floor(hours / 24)} days`;
}

export const creditTone = { ok: "", low: "text-warning", out: "text-destructive" };

/** Settings balance, two decimals. */
export function CreditFigure({ stored }: { stored: number }) {
  return <>{stored < 0 ? "-$" : "$"}{formatCredits(Math.abs(stored))}</>;
}

function dollars(stored: number) {
  return `${stored < 0 ? "-$" : "$"}${formatCredits(Math.abs(stored))}`;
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
