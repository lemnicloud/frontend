import type { KeyboardEvent, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

type SelectionCardProps = {
  selected: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  name?: string;
  value?: string;
  /** Inline puts the icon beside the label on one row, without the description or check. */
  layout?: "stacked" | "inline";
};

/** Shared radio card for runtime, application, and schedule selections. */
export function SelectionCard({ selected, onClick, icon, label, description, disabled, name, value, layout = "stacked" }: SelectionCardProps) {
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!direction && event.key !== "Home" && event.key !== "End") return;
    const group = event.currentTarget.closest('[role="radiogroup"]');
    if (!group) return;
    const cards = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role="radio"]:not(:disabled)'));
    const index = cards.indexOf(event.currentTarget);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? cards.length - 1 : (index + direction + cards.length) % cards.length;
    cards[next]?.focus();
    cards[next]?.click();
  }
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      name={name}
      value={value}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        "relative flex border text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        layout === "inline" ? "min-w-0 items-center gap-2.5 px-3 py-2.5" : "flex-col items-start gap-3 p-4",
        selected && "border-primary bg-primary/5",
        selected && layout === "inline" && "shadow-[inset_3px_0_0_var(--primary)]",
      )}
    >
      {selected && layout === "stacked" && <Check className="absolute top-3 right-3 size-4 text-primary" aria-hidden />}
      {icon}
      {layout === "inline" ? (
        <span className="min-w-0 truncate text-sm font-medium">{label}</span>
      ) : (
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{label}</span>
          {description && <span className="text-xs text-muted-foreground">{description}</span>}
        </span>
      )}
    </button>
  );
}
