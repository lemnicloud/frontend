import { ServiceSelector, type ServiceSelectorScope } from "@/components/service-selector";
import { SelectionCard } from "@/components/selection-card";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { DocsLink } from "@/components/docs-link";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Boxes, Check, ChevronDown, ClipboardPaste, ExternalLink, Eye, EyeOff, Lock, Minus, Plus, Trash2 } from "lucide-react";
import { pb, serviceHost, serviceURLHost, type EnvVar, type Model, type ModelRegion, type Network, type PlatformInfo, type Region, type Service } from "@/lib/pb";
import { formatCpu, formatMemory, parseDotenv } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useIconInvert } from "@/lib/icon-contrast";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** The models (runner pools) a user can deploy to, each with its tiers and runtimes. */
export function useModels() {
  return useQuery({ queryKey: ["models"], queryFn: () => pb.send<Model[]>("/api/platform/models", {}), staleTime: 60_000 });
}

/** The regions a user can create services, volumes and networks in, in display order. */
export function useRegions() {
  return useQuery({
    queryKey: ["regions"],
    queryFn: async () => (await pb.send<{ items: Region[] }>("/api/platform/regions", {})).items ?? [],
    staleTime: 60_000,
  });
}

/** The region a service runs in: its tier's group's, if that tier is still offered. */
export function regionOfTier(models: Model[] | undefined, tierId: string) {
  return findTier(models, tierId)?.model.region;
}

/**
 * The region a service runs in: its tier's group's, or, when that tier is no longer offered, the
 * region named on the service if it's still on offer.
 */
export function useServiceRegion(service: Pick<Service, "tier" | "region_name"> | undefined): ModelRegion | undefined {
  const models = useModels();
  const regions = useRegions();
  if (!service) return undefined;
  return regionOfTier(models.data, service.tier) ?? regions.data?.find((r) => !!service.region_name && r.name === service.region_name);
}

/** A web service's public hostname: from its URL when it has one, else built from its region's domain. */
export function useServiceHost(service: (Pick<Service, "name" | "type" | "tier" | "url" | "region_name">) | undefined, slug: string | undefined) {
  const region = useServiceRegion(service);
  if (!service) return "";
  return serviceURLHost(service) || serviceHost(service, slug, region?.services_domain);
}

/** The tier groups in a region, in the operator's order. */
export function modelsInRegion(models: Model[] | undefined, regionId: string | undefined) {
  return (models ?? []).filter((m) => m.region?.id === regionId);
}

/** A country's ISO 3166-1 alpha-2 code, uppercase, or "" for anything else. */
function countryCode(country: string | undefined) {
  const code = (country ?? "").toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : "";
}

/** A country's flat 3:2 flag (country-flag-icons, served at /app/assets/flags/), or nothing for an unknown code. */
export function CountryFlag({ country, className }: { country?: string; className?: string }) {
  const code = countryCode(country);
  if (!code) return null;
  return (
    <img
      src={`${import.meta.env.BASE_URL}assets/flags/${code}.svg`}
      alt=""
      aria-hidden
      width={21}
      height={14}
      loading="lazy"
      className={cn("h-3.5 w-auto shrink-0 ring-1 ring-foreground/10", className)}
      onError={(e) => { e.currentTarget.hidden = true; }}
    />
  );
}

/** A region as a flag and its display name, with its name in mono when `name` is set. */
export function RegionLabel({ region, name, className }: { region?: Pick<ModelRegion, "name" | "display_name" | "country">; name?: boolean; className?: string }) {
  if (!region) return null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)} title={region.name}>
      <CountryFlag country={region.country} />
      <span className="truncate">{region.display_name || region.name}</span>
      {name && region.display_name && <span className="font-mono text-xs text-muted-foreground">{region.name}</span>}
    </span>
  );
}

/** A region named on a record (`region_name`), shown with its flag and display name when it's on offer. */
export function RegionName({ name, className }: { name?: string; className?: string }) {
  const regions = useRegions();
  if (!name) return null;
  const region = regions.data?.find((r) => r.name === name);
  return <RegionLabel region={region ?? { name, display_name: "", country: "" }} className={className} />;
}

/** Picks a region, as cards like ModelPicker's, even when there is only one. */
export function RegionPicker({
  regions,
  value,
  onChange,
  disabled,
  unavailable,
}: {
  regions: Pick<Region, "id" | "name" | "display_name" | "country">[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Why a region can't be picked right now, if it can't. */
  unavailable?: (r: Pick<Region, "id">) => string | undefined;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Region">
      {regions.map((r) => {
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={value === r.id}
            disabled={(disabled && value !== r.id) || !!unavailable?.(r)}
            title={unavailable?.(r)}
            onClick={() => onChange(r.id)}
            className={cn(
              "flex items-center gap-2.5 border p-3 text-left transition-colors hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50",
              value === r.id && "border-primary bg-primary/5",
            )}
          >
            <CountryFlag country={r.country} className="h-4" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.display_name || r.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{r.name}</span>
          </button>
        );
      })}
    </div>
  );
}

type TierOption = Model["tiers"][number];
type RuntimeOption = Model["runtimes"][number];

/** The model and tier a tier ID belongs to, if it's still offered. */
export function findTier(models: Model[] | undefined, tierId: string) {
  for (const model of models ?? []) {
    const tier = model.tiers.find((t) => t.id === tierId);
    if (tier) return { model, tier };
  }
  return undefined;
}

/** The runtimes offered by any of the models, once each, in the operator's order. */
export function allRuntimes(models: Model[] | undefined) {
  const seen = new Map<string, RuntimeOption>();
  for (const m of models ?? []) for (const r of m.runtimes) if (!seen.has(r.id)) seen.set(r.id, r);
  return [...seen.values()];
}

/** A runtime's icon as uploaded by the operator, or a neutral fallback. */
export function RuntimeIcon({ runtime, className }: { runtime?: RuntimeOption; className?: string }) {
  const img = useRef<HTMLImageElement>(null);
  const { invert, onLoad } = useIconInvert(img, runtime?.icon);
  if (runtime?.icon) return <img ref={img} src={runtime.icon} alt="" onLoad={onLoad} className={cn("object-contain", invert && "grayscale invert", className)} />;
  return <Boxes className={cn("text-muted-foreground", className)} aria-hidden />;
}

/** Picks a model: the kind of machine a service runs on. Tiers depend on it. */
export function ModelPicker({
  models,
  value,
  onChange,
  disabled,
  unavailable,
}: {
  models: Model[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Why a model can't be picked right now, if it can't. */
  unavailable?: (m: Model) => string | undefined;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Model">
      {models.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={value === m.id}
          disabled={(disabled && value !== m.id) || !!unavailable?.(m)}
          title={unavailable?.(m)}
          onClick={() => onChange(m.id)}
          className={cn(
            "flex flex-col items-start gap-1 border p-3 text-left transition-colors hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50",
            value === m.id && "border-primary bg-primary/5",
          )}
        >
          <span className="font-mono text-sm font-semibold">{m.name}</span>
          <span className="text-xs text-muted-foreground">{m.description || `${m.tiers.length} ${m.tiers.length === 1 ? "tier" : "tiers"}`}</span>
        </button>
      ))}
    </div>
  );
}

/** Whether a network is in a region. A network made before regions has none and fits any. */
export function networkInRegion(network: Pick<Network, "region">, regionId: string | undefined) {
  return !network.region || !regionId || network.region === regionId;
}

/** Picks one of a namespace's networks in a region, or none ("" means none). */
export function NetworkSelect({ networks: all, region, value, onChange }: { networks: Network[]; /** Only networks in this region are offered. */ region: string | undefined; value: string; onChange: (id: string) => void }) {
  const networks = all.filter((n) => networkInRegion(n, region) || n.id === value);
  return (
    <Select value={value || "none"} onValueChange={(v) => onChange(v === "none" ? "" : v)}>
      <SelectTrigger className="w-full sm:w-80" aria-label="Network">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No network</SelectItem>
        {networks.map((n) => (
          <SelectItem key={n.id} value={n.id}>
            <span className="font-mono">{n.name}</span>
            <span className="font-mono text-muted-foreground">{n.ip_range}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function usePlatformInfo() {
  return useQuery({ queryKey: ["info"], queryFn: () => pb.send<PlatformInfo>("/api/platform/info", {}), staleTime: 30_000, refetchInterval: 30_000 });
}

/** A tier is big enough for a runtime's minimum. Zero means that resource is not limited. */
export function tierFits(t: { cpu: number; memory_mb: number }, min?: { min_cpu?: number; min_memory_mb?: number }) {
  if ((min?.min_cpu ?? 0) > 0 && t.cpu < min!.min_cpu!) return false;
  if ((min?.min_memory_mb ?? 0) > 0 && t.memory_mb < min!.min_memory_mb!) return false;
  return true;
}

/** "0.5 CPU and 512 MB", or "" when the runtime sets no minimum. */
export function runtimeMinimum(min?: { min_cpu?: number; min_memory_mb?: number }) {
  const parts = [];
  if ((min?.min_cpu ?? 0) > 0) parts.push(`${formatCpu(min!.min_cpu!)} CPU`);
  if ((min?.min_memory_mb ?? 0) > 0) parts.push(formatMemory(min!.min_memory_mb!));
  return parts.join(" and ");
}

type LimitFigure = { value: number; unit: string; dir: string };

/**
 * One speed. The number is its own cell, right-aligned, so 300 lines up with 25. The unit
 * and direction stay together. Empty when this direction isn't limited.
 */
function LimitFigure({ figure, hint }: { figure: LimitFigure | null; hint?: string }) {
  if (!figure) return <><span /><span /></>;
  return (
    <>
      <span className="text-right whitespace-nowrap" title={hint}>{figure.value}</span>
      <span className="whitespace-nowrap" title={hint}>{figure.unit} {figure.dir}</span>
    </>
  );
}

/**
 * A tier's disk and network limits, or nothing when it sets none. Each row is toward the
 * cell, then away from it: read then write, in then out. Out is what a cell sends. The
 * numbers share columns, so they line up whatever their width. Private networks aren't
 * capped, which the network row says on hover. align "right" puts the rows under the tier
 * slider's CPU and memory.
 */
export function TierLimits({ tier, align = "left" }: { tier: TierOption; align?: "left" | "right" }) {
  const rows: { label: string; hint?: string; toward: LimitFigure | null; away: LimitFigure | null }[] = [
    {
      label: "Disk",
      toward: tier.disk_read_mbps ? { value: tier.disk_read_mbps, unit: "MiB/s", dir: "read" } : null,
      away: tier.disk_write_mbps ? { value: tier.disk_write_mbps, unit: "MiB/s", dir: "write" } : null,
    },
    {
      label: "Network",
      hint: "Private networks aren't capped.",
      toward: tier.net_down_mbps ? { value: tier.net_down_mbps, unit: "Mbit/s", dir: "in" } : null,
      away: tier.net_up_mbps ? { value: tier.net_up_mbps, unit: "Mbit/s", dir: "out" } : null,
    },
  ].filter((r) => r.toward || r.away);
  if (!rows.length) return null;
  const hasAway = rows.some((r) => r.away);
  return (
    <dl
      className={cn(
        "grid w-fit items-baseline gap-x-1.5 gap-y-1 text-xs text-muted-foreground",
        hasAway ? "grid-cols-[repeat(6,max-content)]" : "grid-cols-[repeat(3,max-content)]",
        align === "right" && "self-end",
      )}
    >
      {rows.map((r) => (
        <Fragment key={r.label}>
          <dt className={cn("pr-1.5 uppercase tracking-wide", align === "right" && "text-right")} title={r.hint}>
            {r.label}
          </dt>
          <LimitFigure figure={r.toward} hint={r.hint} />
          {hasAway && (
            <>
              <span className="px-1 text-center" aria-hidden="true">{r.toward && r.away ? "·" : ""}</span>
              <LimitFigure figure={r.away} hint={r.hint} />
            </>
          )}
        </Fragment>
      ))}
    </dl>
  );
}

/** Picks a tier by sliding through the tiers in order, with their size spelled out. */
export function TierSlider({
  tiers,
  value,
  onChange,
  minCpu = 0,
  minMemoryMB = 0,
}: {
  tiers: TierOption[];
  value: string;
  onChange: (id: string) => void;
  minCpu?: number;
  minMemoryMB?: number;
}) {
  const fits = (t: TierOption) => tierFits(t, { min_cpu: minCpu, min_memory_mb: minMemoryMB });
  const eligible = tiers.filter(fits);
  if (!tiers.length) return <p className="text-sm text-muted-foreground">No tiers are available for this model yet.</p>;
  if (!eligible.length) {
    return <p className="text-sm text-muted-foreground">No tier on this model has the {runtimeMinimum({ min_cpu: minCpu, min_memory_mb: minMemoryMB })} this runtime needs.</p>;
  }
  const index = Math.max(0, tiers.findIndex((t) => t.id === value));
  const tier = tiers[index] ?? eligible[0];
  const pick = (i: number) => {
    const next = tiers.slice(i).find(fits) ?? eligible[eligible.length - 1];
    onChange(next.id);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-2xl font-semibold">{tier.name}</div>
          <div className="text-sm text-muted-foreground">per cell</div>
        </div>
        <div className="flex gap-6 text-right">
          <Metric label="CPU" value={formatCpu(tier.cpu)} />
          <Metric label="Memory" value={formatMemory(tier.memory_mb)} />
        </div>
      </div>
      <TierLimits tier={tier} align="right" />
      <Slider
        min={0}
        max={tiers.length - 1}
        step={1}
        value={[index]}
        onValueChange={([i]) => pick(i)}
        disabled={eligible.length < 2}
        aria-label="Tier"
      />
      <div className="flex justify-between font-mono text-xs text-muted-foreground">
        {tiers.map((t, i) => (
          <button
            key={t.id}
            type="button"
            disabled={!fits(t)}
            onClick={() => onChange(t.id)}
            className={cn("hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40", i === index && "font-semibold text-foreground")}
          >
            {t.name}
          </button>
        ))}
      </div>
      {(minCpu > 0 || minMemoryMB > 0) && (
        <p className="text-xs text-muted-foreground">This runtime needs at least {runtimeMinimum({ min_cpu: minCpu, min_memory_mb: minMemoryMB })}.</p>
      )}
    </div>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono text-lg tabular-nums">{value}</div>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}

/** A −/+ stepper for the number of cells. */
export type CellCount = number | "ondemand";

export function CellStepper({ value, onChange, max = 20, allowOndemand = false, plusHint }: { value: CellCount; onChange: (n: CellCount) => void; max?: number; allowOndemand?: boolean; plusHint?: string }) {
  const steps: CellCount[] = [0, ...(allowOndemand ? ["ondemand" as const] : []), ...Array.from({ length: max }, (_, i) => i + 1)];
  const index = steps.indexOf(value);
  const atEnd = index < 0 || index >= steps.length - 1;
  const plus = (
    <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={() => onChange(steps[index + 1])} disabled={atEnd} aria-label="More cells">
      <Plus />
    </Button>
  );
  return (
    <div className="pixel-join relative inline-flex items-center border">
      <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={() => onChange(steps[index - 1])} disabled={index <= 0} aria-label="Fewer cells">
        <Minus />
      </Button>
      <span className={cn("px-2 text-center font-mono whitespace-nowrap tabular-nums", value === "ondemand" ? "text-sm" : "min-w-12 text-lg")} aria-live="polite">
        {value === "ondemand" ? "On-demand" : value}
      </span>
      {plusHint ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex shrink-0" tabIndex={atEnd ? 0 : undefined}>{plus}</span>
          </TooltipTrigger>
          <TooltipContent>{plusHint}</TooltipContent>
        </Tooltip>
      ) : plus}
    </div>
  );
}

/** Picks a runtime from a grid of cards: icon, name and the operator's description. */
export function RuntimePicker({ runtimes, value, onChange, label = "Runtime" }: { runtimes: RuntimeOption[]; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-1.5" role="radiogroup" aria-label={label}>
      {runtimes.map((r) => (
        <SelectionCard
          key={r.id}
          layout="inline"
          selected={value === r.id}
          onClick={() => onChange(r.id)}
          icon={<RuntimeIcon runtime={r} className="size-7 shrink-0" />}
          label={r.name}
        />
      ))}
    </div>
  );
}

/** The chosen runtime in full: its description, a guide when there is one, and settings that follow it. */
export function RuntimeSpotlight({ runtime, docs, children }: { runtime: RuntimeOption; docs?: string; children?: ReactNode }) {
  return (
    <div className="mt-3 border border-primary/40 bg-primary/5 p-4" aria-live="polite">
      <div className="flex items-start gap-4">
        <RuntimeIcon runtime={runtime} className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <p className="truncate text-sm font-semibold">{runtime.name}</p>
            {docs && <DocsLink path={docs} topic={runtime.name} />}
          </div>
          {runtime.description && <p className="mt-1 text-sm text-muted-foreground">{runtime.description}</p>}
        </div>
      </div>
      {children && <div className="mt-4 border-t border-dashed border-primary/30 pt-4">{children}</div>}
    </div>
  );
}

export interface EnvRow {
  type?: "service";
  runtime?: string;
  key: string;
  value: string;
  secret: boolean;
  /** A stored secret: its value is never shown, and leaving it empty keeps it. */
  stored: boolean;
  /** Set by the runtime: the row can't be removed or renamed. */
  required?: boolean;
  description?: string;
  /** The runtime requires this value to be a secret, so the switch stays on. */
  lockSecret?: boolean;
  /** The runtime sets this once. After the service exists, the value stays. */
  immutable?: boolean;
  /** The stored variable is already immutable, so the value cannot be edited. */
  locked?: boolean;
  /** When the variable is used. Empty means run. */
  stage?: "run" | "build";
}

export type RequiredEnvs = NonNullable<Model["runtimes"][number]["required_envs"]>;

/** Puts a runtime's required variables first and locks them. Filled-in rows from a previous runtime stay. */
export function applyRequired(rows: EnvRow[], required?: RequiredEnvs): EnvRow[] {
  const spec = required ?? {};
  const used = new Set<string>();
  const head: EnvRow[] = [];
  for (const [key, s] of Object.entries(spec)) {
    used.add(key);
    const prev = rows.find((r) => r.key === key);
    head.push({
      key,
      type: s.type,
      runtime: s.runtime,
      // A row the user already has keeps its value, including a stored secret's blank.
      // A new row starts from the runtime's default.
      value: prev?.value ?? s.default ?? "",
      secret: s.secret || !!prev?.secret,
      stored: prev?.stored ?? false,
      required: true,
      description: s.description || undefined,
      lockSecret: s.secret,
      immutable: s.immutable || !!prev?.immutable,
      locked: !!prev?.locked,
    });
  }
  const rest = rows.filter((r) => !used.has(r.key) && !r.required);
  const kept = rows
    .filter((r) => r.required && !used.has(r.key) && (r.value.trim() !== "" || r.stored))
    .map((r) => ({ ...r, required: false, lockSecret: false, description: undefined }));
  return [...head, ...rest, ...kept];
}

/** Edits a set of environment variables, with .env pasting and secrets. */
export function EnvEditor({ rows, onChange, stage, namespace, network, serviceId }: ServiceSelectorScope & { rows: EnvRow[]; onChange: (rows: EnvRow[]) => void; /** The stage of every row added here. */ stage?: "run" | "build" }) {
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState("");
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const update = (i: number, patch: Partial<EnvRow>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  return (
    <div className="@container/env flex min-w-0 flex-col gap-2">
      {rows.length > 0 && (
        <div className="hidden grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto_auto] items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground @xl/env:grid">
          <span>Key</span>
          <span>Value</span>
          <span>Secret</span>
          <span className="sr-only">Remove</span>
        </div>
      )}
      {rows.map((r, i) => (
        <div key={r.required ? r.key : i} className="flex min-w-0 flex-col gap-2 border p-3 @xl/env:gap-1 @xl/env:border-0 @xl/env:p-0">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @xl/env:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto_auto]">
            <div className="col-span-2 min-w-0 @xl/env:col-span-1">
              <span className="mb-1 block text-xs uppercase tracking-wide text-muted-foreground @xl/env:hidden">Key</span>
              <Input
                className="font-mono"
                placeholder="KEY"
                value={r.key}
                disabled={r.stored || r.required || r.locked || r.immutable}
                onChange={(e) => update(i, { key: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_") })}
                aria-label="Variable name"
              />
            </div>
            <div className="col-span-2 min-w-0 @xl/env:col-span-1">
              <span className="mb-1 block text-xs uppercase tracking-wide text-muted-foreground @xl/env:hidden">Value</span>
              <div className="relative min-w-0">
                {r.type === "service" ? <ServiceSelector namespace={namespace} network={network} serviceId={serviceId} runtime={r.runtime} value={r.value} onChange={(value) => update(i, { value })} disabled={r.locked} required={r.required} label={`Value of ${r.key}`} /> : <Input
                  className="pr-9 font-mono"
                  type={r.secret && !revealed[i] ? "password" : "text"}
                  placeholder={r.stored ? "•••••••• (unchanged)" : "value"}
                  value={r.value}
                  disabled={r.locked}
                  onChange={(e) => update(i, { value: e.target.value })}
                  aria-label={`Value of ${r.key || "variable"}`}
                />}
                {r.secret && (
                  <button
                    type="button"
                    className="absolute inset-y-0 right-2 text-muted-foreground hover:text-foreground"
                    onClick={() => setRevealed({ ...revealed, [i]: !revealed[i] })}
                    aria-label={revealed[i] ? "Hide value" : "Show value"}
                  >
                    {revealed[i] ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                )}
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex items-center gap-1.5 px-1">
                  <Switch checked={r.secret} disabled={r.type === "service" || r.stored || r.lockSecret || r.locked || r.immutable} onCheckedChange={(v) => update(i, { secret: v })} aria-label={`Secret ${r.key}`} />
                  <Lock className={cn("size-3.5", r.secret ? "text-foreground" : "text-muted-foreground/40")} />
                  <span className="text-xs text-muted-foreground @xl/env:hidden">Secret</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>{r.lockSecret ? "This runtime requires a secret." : "Secrets are write-only: nobody can read them back."}</TooltipContent>
            </Tooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={r.required}
              title={r.required ? "Required by the runtime" : undefined}
              onClick={() => onChange(rows.filter((_, n) => n !== i))}
              aria-label={`Remove ${r.key || "variable"}`}
            >
              <Trash2 />
            </Button>
          </div>
          {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { key: "", value: "", secret: false, stored: false, stage }])}>
          <Plus /> Add variable
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setPasting(true)}>
          <ClipboardPaste /> Paste .env
        </Button>
      </div>
      <Dialog open={pasting} onOpenChange={setPasting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paste a .env file</DialogTitle>
            <DialogDescription>KEY=value lines; comments and blank lines are skipped. Existing keys are replaced.</DialogDescription>
          </DialogHeader>
          <Textarea className="min-h-48 font-mono text-xs" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"DATABASE_URL=postgres://…\nLOG_LEVEL=info"} autoFocus />
          <DialogFooter>
            <Button
              onClick={() => {
                const parsed = parseDotenv(paste);
                const byKey = new Map(rows.map((r) => [r.key, r]));
                for (const p of parsed) {
                  const prev = byKey.get(p.key);
                  if (prev?.locked) continue;
                  byKey.set(p.key, {
                    key: p.key,
                    value: p.value,
                    secret: prev?.lockSecret ? true : (prev?.secret ?? false),
                    stored: false,
                    required: prev?.required,
                    description: prev?.description,
                    lockSecret: prev?.lockSecret,
                    immutable: prev?.immutable,
                    locked: prev?.locked,
                    stage: prev?.stage ?? stage,
                  });
                }
                onChange([...byKey.values()].filter((r) => r.key));
                setPaste("");
                setPasting(false);
              }}
            >
              Add {parseDotenv(paste).length || ""} variables
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Build variables, hidden until opened. The count says when some are set. */
export function BuildVariables({ rows, onChange }: { rows: EnvRow[]; onChange: (rows: EnvRow[]) => void }) {
  const [open, setOpen] = useState(false);
  const count = rows.filter((r) => r.key.trim()).length;
  return (
    <div className="grid gap-1.5">
      <button type="button" className="flex w-full items-center gap-2 text-left text-sm font-medium" aria-expanded={open} onClick={() => setOpen(!open)}>
        Build variables <span className="text-xs font-normal text-muted-foreground">{count > 0 ? `${count} set` : "Optional"}</span>
        <ChevronDown className={cn("ml-auto size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">Environment variables during the build phase.</p>
          <div className="mt-2"><EnvEditor rows={rows} onChange={onChange} stage="build" /></div>
        </>
      )}
    </div>
  );
}

/** A link to a runtime's own documentation of its variables, when it has one. */
export function EnvReference({ href }: { href?: string }) {
  if (!href || !/^https?:\/\//.test(href)) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
      Variable reference <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  );
}

/** The sentence shown when a runtime's advisory requirements are not met. */
export function runtimeRequirementText(requirements: RuntimeOption["requirements"], label: (runtime: string) => string) {
  const names = (requirements?.services ?? []).map((item) => label(item.runtime)).filter(Boolean);
  if (requirements?.private_network && names.length) return `Requires a private network containing ${joinNames(names)}.`;
  if (requirements?.private_network) return "Requires a private network.";
  if (names.length) return `Requires ${joinNames(names)}.`;
  return "";
}

function joinNames(names: string[]) {
  if (names.length < 2) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Whether the selected network already satisfies a runtime's advisory requirements. */
export function useRuntimeRequirementCheck(namespaceId: string | undefined, networkId: string, requirements: RuntimeOption["requirements"]) {
  const services = (requirements?.services ?? []).map((item) => item.runtime).filter(Boolean);
  const needsNetwork = !!requirements?.private_network || services.length > 0;
  const results = useQueries({
    queries: services.map((runtime) => ({
      queryKey: ["runtime-requirement", namespaceId, networkId, runtime],
      enabled: !!namespaceId && !!networkId,
      retry: false,
      staleTime: 10_000,
      queryFn: () => pb.send<{ items: { id: string }[] }>(`/api/namespaces/${namespaceId}/service-options`, { query: { network: networkId, runtime, page: 1 } }),
    })),
  });
  const failed = results.some((result) => result.isError);
  const missing = !!networkId && results.some((result) => result.isSuccess && (result.data?.items.length ?? 0) === 0);
  const pending = needsNetwork && !!networkId && !failed && !missing && results.some((result) => result.isPending);
  const unmet = needsNetwork && (!networkId || failed || missing);
  return { pending, failed, unmet };
}

/** The request body for PUT /api/services/{id}/env. */
export function envPayload(rows: EnvRow[]) {
  return {
    vars: rows
      .filter((r) => r.key.trim())
      .map((r) => ({ key: r.key.trim(), secret: r.secret, value: r.stored && r.value === "" ? null : r.value, stage: r.stage ?? "run" })),
  };
}

/** Whether the editor differs from the last loaded variables, ignoring blank unsaved rows. */
export function envDirty(rows: EnvRow[], original: EnvRow[]) {
  const fingerprint = (list: EnvRow[]) =>
    JSON.stringify(
      list
        .filter((r) => r.key.trim() || r.value !== "" || r.stored || r.required)
        .map((r) => ({ key: r.key.trim(), value: r.value, secret: !!r.secret, stored: !!r.stored, stage: r.stage ?? "run" })),
    );
  return fingerprint(rows) !== fingerprint(original);
}

/** The request body when one card edits some variables: the rest are sent back unchanged. */
export function envPayloadKeeping(rows: EnvRow[], others: EnvVar[]) {
  return {
    vars: [
      ...envPayload(rows).vars,
      ...others.map((v) => ({ key: v.key, secret: v.secret, value: null, stage: v.stage })),
    ],
  };
}
