import { useEffect, useState } from "react";
import { Globe, KeyRound, Loader2, PowerOff, type LucideIcon } from "lucide-react";
import { CopyText } from "@/components/service-domains";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type S3Level = "off" | "private" | "public";

const levels: { value: S3Level; label: string; icon: LucideIcon; explain: string }[] = [
  { value: "off", label: "Off", icon: PowerOff, explain: "Not reachable over S3." },
  { value: "private", label: "Private", icon: KeyRound, explain: "Needs an access key." },
  { value: "public", label: "Public", icon: Globe, explain: "Anyone with the link can download." },
];

/** A volume's S3 state in its row, so a public one stands out. Nothing shows while it's off. */
export function S3Badge({ level }: { level: S3Level }) {
  if (level === "off") return null;
  const Icon = level === "public" ? Globe : KeyRound;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", level === "public" ? "font-medium text-foreground" : "text-muted-foreground")}>
      <Icon className={cn("size-3", level === "public" && "text-warning")} />
      S3 {level}
    </span>
  );
}

/** Who can reach a volume over S3, as one choice. Public can't exist without S3, so there are
    three states. Nothing changes until it's saved, and the button says what saving will do. */
export function S3AccessDialog({ name, endpoint, level, open, pending, onOpenChange, onSave }: { name: string; endpoint: string; level: S3Level; open: boolean; pending: boolean; onOpenChange: (open: boolean) => void; onSave: (level: S3Level) => void }) {
  const [choice, setChoice] = useState(level);
  useEffect(() => {
    if (open) setChoice(level);
  }, [open, level]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>S3 access</DialogTitle>
          <DialogDescription>Choose who can reach <span className="font-mono text-foreground">{name}</span> with S3 tools.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label={`S3 access for ${name}`} className="grid min-w-0 gap-2">
          {levels.map((l) => (
            <label key={l.value} className={cn("flex cursor-pointer items-start gap-3 border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", choice === l.value ? (l.value === "public" ? "border-warning bg-warning/10" : "border-primary bg-primary/5") : "hover:bg-muted/30")}>
              <input type="radio" name={`s3-${name}`} value={l.value} checked={choice === l.value} onChange={() => setChoice(l.value)} className="sr-only" />
              <l.icon className={cn("mt-0.5 size-4 shrink-0", choice === l.value ? (l.value === "public" ? "text-warning" : "text-primary") : "text-muted-foreground")} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{l.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{l.explain}</span>
              </span>
            </label>
          ))}
        </div>
        {choice !== "off" && (
          <div className="min-w-0 text-xs text-muted-foreground">
            {endpoint ? <><p className="mb-1">Address</p><CopyText value={endpoint} label={`address for ${name}`} /></> : <>Bucket <span className="font-mono text-foreground">{name}</span></>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || choice === level} onClick={() => onSave(choice)}>{pending && <Loader2 className="animate-spin" />}{choice === level ? "Save" : choice === "public" ? "Make public" : choice === "off" ? "Turn off" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
