import { Link } from "@tanstack/react-router";
import { Coins } from "lucide-react";
import { formatCredits } from "@/lib/format";
import { availableCredits } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A namespace's balance, what it spends an hour, and how long the balance lasts at that rate.
    perHour includes running on-demand services at their estimate (one cell awake 25% of the time). */
export function useCredits(ns: string) {
  const namespace = useNamespace(ns);
  const usage = useNamespaceUsage(namespace.data?.id);
  const balance = availableCredits(namespace.data);
  const ondemandPerHour = usage.data?.used.ondemand_estimated_credits_per_hour ?? 0;
  const perHour = (usage.data?.used.credits_per_hour ?? 0) + ondemandPerHour;
  const storagePerHour = usage.data?.used.storage_credits_per_hour ?? 0;
  const hoursLeft = perHour > 0 ? Math.max(0, balance / perHour) : Infinity;
  const state: "ok" | "low" | "out" = balance < 0 ? "out" : hoursLeft < 24 ? "low" : "ok";
  return { loaded: namespace.isSuccess, balance, perHour, storagePerHour, ondemandPerHour, hoursLeft, state };
}

/** How long the balance lasts, as billing and the balance's tooltip say it: "About 3 days at
    current usage", "Over 1 year at current usage", "No charges right now", "Balance below zero". */
export function runwayLabel(c: Pick<ReturnType<typeof useCredits>, "state" | "perHour" | "hoursLeft">) {
  if (c.state === "out") return "Balance below zero";
  if (c.perHour <= 0) return "No charges right now";
  if (c.hoursLeft > 24 * 365) return "Over 1 year at current usage";
  const runway = formatRunway(c.hoursLeft);
  return `${runway[0].toUpperCase()}${runway.slice(1)} at current usage`;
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
        {c.perHour > 0 && c.state !== "out" ? `${dollars(c.perHour)} an hour. ` : ""}
        {runwayLabel(c)}.
      </TooltipContent>
    </Tooltip>
  );
}
