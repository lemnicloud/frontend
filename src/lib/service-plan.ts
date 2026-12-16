import type { Model, NamespaceUsage } from "@/lib/pb";
import { formatCpu, formatMemory, formatStorage } from "@/lib/format";

// Sizing rules shared by the new service page and service templates.

type Minimum = { min_cpu?: number; min_memory_mb?: number };

/** A tier is big enough for a runtime's minimum. Zero means that resource is not limited. */
export function tierFits(t: { cpu: number; memory_mb: number }, min?: Minimum) {
  if ((min?.min_cpu ?? 0) > 0 && t.cpu < min!.min_cpu!) return false;
  if ((min?.min_memory_mb ?? 0) > 0 && t.memory_mb < min!.min_memory_mb!) return false;
  return true;
}

/** The first model that offers a runtime with a tier that fits it, and its first such tier. */
export function defaultPlacement(models: Model[], runtimeId: string, min?: Minimum) {
  for (const model of models) {
    if (!model.runtimes.some((r) => r.id === runtimeId)) continue;
    const tier = model.tiers.find((t) => tierFits(t, min));
    if (tier) return { model, tier };
  }
  return undefined;
}

/** The first placement with the recommended CPU and memory, or the first that fits when no tier has it. */
export function recommendedPlacement(models: Model[], runtimeId: string, min?: Minimum, recommended?: Minimum) {
  return defaultPlacement(models, runtimeId, { min_cpu: Math.max(min?.min_cpu ?? 0, recommended?.min_cpu ?? 0), min_memory_mb: Math.max(min?.min_memory_mb ?? 0, recommended?.min_memory_mb ?? 0) }) ?? defaultPlacement(models, runtimeId, min);
}

/** What a namespace has left under its limits. Absent means no limit, or not loaded yet. */
export interface Remaining {
  cpu?: number;
  memoryMB?: number;
  storageMB?: number;
  networks?: number;
}

export function remainingLimits(usage?: Pick<NamespaceUsage, "limits" | "used">): Remaining {
  const left = (limit: number | undefined, used: number | undefined) => (limit !== undefined && used !== undefined ? Math.max(0, limit - used) : undefined);
  return {
    cpu: left(usage?.limits.cpu, usage?.used.cpu),
    memoryMB: left(usage?.limits.memory_mb, usage?.used.memory_mb),
    storageMB: left(usage?.limits.storage_mb, usage?.used.storage_mb),
    networks: left(usage?.limits.networks, usage?.used.networks),
  };
}

/** Why the namespace can't run this much more, or "". */
export function computeProblem(left: Remaining, cpu: number, memoryMB: number) {
  if (left.cpu !== undefined && cpu > left.cpu + 1e-9) return `This namespace has ${formatCpu(left.cpu)} left, and this needs ${formatCpu(cpu)}.`;
  if (left.memoryMB !== undefined && memoryMB > left.memoryMB) return `This namespace has ${formatMemory(left.memoryMB)} of memory left, and this needs ${formatMemory(memoryMB)}.`;
  return "";
}

/** Why the namespace can't hold this much more volume space, or "". */
export function storageProblem(left: Remaining, mb: number) {
  return left.storageMB !== undefined && mb > left.storageMB ? `This namespace has ${formatStorage(left.storageMB)} of volume space left.` : "";
}
