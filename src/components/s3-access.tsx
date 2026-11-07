import { Globe, KeyRound, PowerOff, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type S3Level = "off" | "private" | "public";

const levels: { value: S3Level; label: string; icon: LucideIcon; explain: string }[] = [
  { value: "off", label: "Off", icon: PowerOff, explain: "Not reachable over S3." },
  { value: "private", label: "Private", icon: KeyRound, explain: "Needs an access key." },
  { value: "public", label: "Public", icon: Globe, explain: "Anyone with the link can download." },
];

const levelLabel: Record<S3Level, string> = { off: "Off", private: "Private", public: "Public" };

/** A volume's S3 state, so a public one stands out. Off shows nothing unless showOff is set.
    bare drops the "S3" prefix, for a column already headed S3. */
export function S3Badge({ level, showOff, bare }: { level: S3Level; showOff?: boolean; bare?: boolean }) {
  if (level === "off" && !showOff) return null;
  const Icon = level === "public" ? Globe : level === "private" ? KeyRound : PowerOff;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", level === "public" ? "font-medium text-foreground" : "text-muted-foreground")}>
      <Icon className={cn("size-3", level === "public" && "text-warning")} />
      {bare ? levelLabel[level] : `S3 ${level}`}
    </span>
  );
}

/** A bucket name that can also be a hostname label, so virtual-hosted URLs work for it. */
export const dnsLabel = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** Who can reach a volume over S3, as one choice. Public can't exist without S3, so there are
    three states. */
export function S3LevelPicker({ name, value, onChange, disabled }: { name: string; value: S3Level; onChange: (level: S3Level) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={`S3 access for ${name}`} className="grid min-w-0 gap-2 sm:grid-cols-3">
      {levels.map((l) => (
        <label key={l.value} className={cn("flex items-start gap-3 border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", disabled ? "cursor-default" : "cursor-pointer", value === l.value ? (l.value === "public" ? "border-warning bg-warning/10" : "border-primary bg-primary/5") : !disabled && "hover:bg-muted/30", disabled && value !== l.value && "opacity-60")}>
          <input type="radio" name={`s3-${name}`} value={l.value} checked={value === l.value} disabled={disabled} onChange={() => onChange(l.value)} className="sr-only" />
          <l.icon className={cn("mt-0.5 size-4 shrink-0", value === l.value ? (l.value === "public" ? "text-warning" : "text-primary") : "text-muted-foreground")} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{l.label}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{l.explain}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

/** What saving a change from one level to another does, as a button label. */
export function s3SaveLabel(from: S3Level, to: S3Level) {
  if (from === to) return "Save";
  if (to === "public") return "Make public";
  if (to === "off") return "Turn off";
  return from === "off" ? "Turn on" : "Make private";
}
