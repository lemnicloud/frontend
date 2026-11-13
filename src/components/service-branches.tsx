import { DocsLink } from "@/components/docs-link";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, GitBranch, GitFork, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { pb, type EnvVar, type Service, type Volume } from "@/lib/pb";
import { branchNameMax, formatMemory } from "@/lib/format";
import { allRuntimes, applyRequired, BuildVariables, EnvEditor, envPayload, findTier, ModelPicker, tierFits, TierSlider, useModels, type EnvRow } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { SizeInput, toMB, useVolumes, type Unit } from "@/pages/Volumes";
import { useNetworks } from "@/pages/Networks";

/** A service's branches: the services that deploy other branches of its repository. */
export function useBranches(service?: Service) {
  return useQuery({
    queryKey: ["branches", service?.id],
    enabled: !!service && !service.parent,
    refetchInterval: 5000,
    queryFn: () => pb.collection("services").getFullList<Service>({ filter: pb.filter("parent = {:p}", { p: service!.id }), sort: "name" }),
  });
}

/** The Git branch is gone from the repository. */
export function MissingRefNotice({ service, className }: { service: Service; className?: string }) {
  if (!service.ref_missing_since) return null;
  return (
    <span className={className ?? "inline-flex items-center gap-1.5 text-warning"}>
      <AlertTriangle className="size-3.5 shrink-0" />
      Git branch no longer exists
    </span>
  );
}

/** "Branch of api" in a branch's header, linked to its parent. */
export function BranchOf({ ns, service }: { ns: string; service: Service }) {
  const parent = useQuery({
    queryKey: ["service-by-id", service.parent],
    enabled: !!service.parent,
    queryFn: () => pb.collection("services").getOne<Service>(service.parent!),
  });
  if (!service.parent) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <GitFork className="size-4" />
      Branch of{" "}
      {parent.data ? (
        <Link to="/ns/$ns/services/$service" params={{ ns, service: parent.data.name }} className="font-mono text-foreground hover:underline">
          {parent.data.name}
        </Link>
      ) : (
        <span className="font-mono">…</span>
      )}
    </span>
  );
}

/** A parent's branches, and the way to make one. */
export function BranchesCard({ ns, service }: { ns: string; service: Service }) {
  const branches = useBranches(service);
  const [open, setOpen] = useState(false);
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><GitFork className="size-4 text-primary" />Branches<DocsLink path="services/branches/" topic="Branches" /></CardTitle>
        <CardDescription>Services that deploy other branches of this repository, each with its own variables, volumes and address.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {branches.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm">Branches couldn’t be loaded.<Button variant="outline" size="sm" onClick={() => void branches.refetch()}>Retry</Button></div>
        ) : branches.data?.length ? (
          <ul className="divide-y border">
            {branches.data.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3 text-sm">
                <Link to="/ns/$ns/services/$service" params={{ ns, service: b.name }} className="min-w-0 truncate font-mono font-medium hover:underline">{b.name}</Link>
                <span className="flex min-w-0 items-center gap-3 text-xs text-muted-foreground">
                  <MissingRefNotice service={b} />
                  <span className="inline-flex min-w-0 items-center gap-1.5"><GitBranch className="size-3.5 shrink-0" /><span className="truncate font-mono">{b.ref}</span></span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{branches.isLoading ? "Loading branches…" : "No branches yet. A branch deploys another Git branch, like staging, as a service of its own."}</p>
        )}
      </CardContent>
      <CardFooter className="justify-end border-t">
        <Button variant="outline" onClick={() => setOpen(true)}><Plus />New branch</Button>
      </CardFooter>
      {open && <NewBranchDialog ns={ns} parent={service} open onOpenChange={setOpen} />}
    </Card>
  );
}

type VolumePlan = { data: "empty" | "copy"; size: string; unit: Unit; name: string; nameEdited: boolean };

function initialPlan(v: Volume): VolumePlan {
  const gb = v.size_mb >= 1024 && v.size_mb % 1024 === 0;
  return { data: "empty", size: String(gb ? v.size_mb / 1024 : v.size_mb), unit: gb ? "GB" : "MB", name: "", nameEdited: false };
}

/** The smallest size a copy of v fits in: what it stores, and 16 MB to spare. */
function copyFloorMB(v: Volume) {
  return Math.ceil((v.used_bytes ?? 0) / 1048576) + 16;
}

function NewBranchDialog({ ns, parent, open, onOpenChange }: { ns: string; parent: Service; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const models = useModels();
  const runtime = allRuntimes(models.data).find((r) => r.id === parent.runtime);
  const required = runtime?.required_envs;
  const placed = findTier(models.data, parent.tier);
  const prefix = `${parent.name}-`;
  const [suffix, setSuffix] = useState("");
  const [ref, setRef] = useState("");
  const [tier, setTier] = useState(parent.tier);
  const [groupId, setGroupId] = useState("");
  const [joinNetwork, setJoinNetwork] = useState(false);
  const vars = useQuery({
    queryKey: ["env", parent.id, parent.env_version],
    queryFn: () => pb.send<{ vars: EnvVar[] }>(`/api/services/${parent.id}/env`, {}).then((r) => r.vars),
  });
  const [runRows, setRunRows] = useState<EnvRow[]>([]);
  const [buildRows, setBuildRows] = useState<EnvRow[]>([]);
  const [envReady, setEnvReady] = useState(false);
  useEffect(() => {
    if (!vars.data || envReady) return;
    const row = (v: EnvVar): EnvRow => ({ key: v.key, value: v.secret ? "" : v.value, secret: v.secret, stored: v.secret, immutable: v.immutable, locked: v.immutable, stage: v.stage === "build" ? "build" : undefined });
    setRunRows(applyRequired(vars.data.filter((v) => v.stage !== "build").map(row), required));
    setBuildRows(vars.data.filter((v) => v.stage === "build").map(row));
    setEnvReady(true);
  }, [vars.data, required, envReady]);

  const volumes = useVolumes(parent.namespace);
  const parentVolumes = useMemo(() => (volumes.data ?? []).filter((v) => v.service === parent.id && v.desired_state === "present"), [volumes.data, parent.id]);
  const [plans, setPlans] = useState<Record<string, VolumePlan>>({});
  useEffect(() => {
    setPlans((prev) => {
      const next = { ...prev };
      for (const v of parentVolumes) if (!next[v.id]) next[v.id] = initialPlan(v);
      return next;
    });
  }, [parentVolumes]);
  const networks = useNetworks(parent.namespace);
  const network = networks.data?.find((n) => n.id === parent.network);

  const name = prefix + suffix.trim();
  const left = branchNameMax - name.length;
  const hasVolumes = parentVolumes.length > 0;
  const groups = (models.data ?? []).filter((m) => m.runtimes.some((r) => r.id === parent.runtime) && (!hasVolumes || !placed || m.pool === placed.model.pool));
  const model = groups.find((m) => m.id === groupId) ?? groups.find((m) => m.tiers.some((t) => t.id === tier)) ?? placed?.model;
  const selected = model?.tiers.find((t) => t.id === tier);
  const pickGroup = (id: string) => {
    setGroupId(id);
    const next = groups.find((m) => m.id === id);
    if (next && !next.tiers.some((t) => t.id === tier)) setTier(next.tiers.find((t) => tierFits(t, runtime))?.id ?? "");
  };
  useEffect(() => {
    if (!models.data || groups.some((m) => m.tiers.some((t) => t.id === tier))) return;
    setTier(parent.tier);
    setGroupId("");
  }, [models.data, groups, tier, parent.tier]);
  const volumeName = (v: Volume, plan?: VolumePlan) => (plan?.nameEdited ? plan.name : `${v.name}-${suffix.trim() || "branch"}`);
  const problems = parentVolumes.flatMap((v) => {
    const plan = plans[v.id];
    if (!plan) return [];
    const mb = toMB(plan.size, plan.unit);
    if (!mb) return [`Enter a size for ${volumeName(v, plan)}.`];
    if (plan.data === "copy" && mb < copyFloorMB(v)) return [`A copy of ${v.name} needs at least ${formatMemory(copyFloorMB(v))}.`];
    if (plan.data === "copy" && v.status !== "ready") return [`The volume ${v.name} isn't ready, so its data can't be copied yet.`];
    return [];
  });
  const valid = !!suffix.trim() && left >= 0 && !!ref.trim() && !!selected && tierFits(selected, runtime) && envReady && problems.length === 0;

  const create = useMutation({
    mutationFn: () =>
      pb.send<{ service: Service; deploy_error?: string }>(`/api/services/${parent.id}/branches`, {
        method: "POST",
        body: {
          name,
          ref: ref.trim(),
          tier,
          env: envPayload([...runRows, ...buildRows.map((r) => ({ ...r, stage: "build" as const }))]).vars,
          volumes: Object.fromEntries(parentVolumes.map((v) => {
            const plan = plans[v.id] ?? initialPlan(v);
            return [v.id, { data: plan.data, size_mb: toMB(plan.size, plan.unit), name: volumeName(v, plan) }];
          })),
          join_network: joinNetwork,
        },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["services"] });
      qc.invalidateQueries({ queryKey: ["branches", parent.id] });
      qc.invalidateQueries({ queryKey: ["volumes"] });
      if (r.deploy_error) toast.warning(`Created ${r.service.name}. ${r.deploy_error}`);
      else toast.success(`Created ${r.service.name}. Deploying ${ref.trim()}.`);
      onOpenChange(false);
      navigate({ to: "/ns/$ns/services/$service", params: { ns, service: r.service.name } });
    },
    onError: (e: any) => toast.error(e?.response?.message ?? e.message),
  });
  const setPlan = (id: string, patch: Partial<VolumePlan>) => setPlans((p) => ({ ...p, [id]: { ...(p[id] ?? initialPlan(parentVolumes.find((v) => v.id === id)!)), ...patch } }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>New branch of {parent.name}</DialogTitle>
          <DialogDescription>Deploys another branch of the same repository as its own service. It starts with one cell, and builds with {parent.name}’s settings and credentials.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="branch-name">Name</Label>
              <div className="flex min-w-0 items-stretch">
                {/* One line however long the parent's name: a long prefix is cut, and the full name shows below. */}
                <span title={prefix} className="flex max-w-[60%] shrink-0 items-center border border-r-0 bg-muted/40 px-3 font-mono text-sm text-muted-foreground"><span className="truncate whitespace-nowrap">{prefix}</span></span>
                <Input id="branch-name" className="min-w-0 flex-1 font-mono" placeholder="staging" value={suffix} onChange={(e) => setSuffix(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} spellCheck={false} autoComplete="off" autoFocus aria-invalid={left < 0} />
              </div>
              <p className={left < 0 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {suffix.trim() && <><span className="break-all font-mono text-foreground">{name}</span> · </>}
                {left < 0 ? `${-left} ${-left === 1 ? "character" : "characters"} too long.` : `${left} ${left === 1 ? "character" : "characters"} left.`}
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="branch-ref">Git branch</Label>
              <div className="relative"><GitBranch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input id="branch-ref" className="pl-9 font-mono" placeholder="staging" value={ref} onChange={(e) => setRef(e.target.value)} spellCheck={false} autoComplete="off" /></div>
              <p className="text-xs text-muted-foreground">A branch or tag in the repository, other than {parent.ref}.</p>
            </div>
          </div>

          <section className="flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-medium">Compute</h3>
              <p className="mt-1 text-xs text-muted-foreground">Starts with one cell.{hasVolumes ? ` Volumes are created on the same machines as ${parent.name}’s.` : ""}</p>
            </div>
            {groups.length > 1 ? (
              <ModelPicker models={groups} value={model?.id ?? ""} onChange={pickGroup} />
            ) : model && (
              <div className="flex items-baseline justify-between gap-4 border bg-muted/40 px-3 py-2 text-sm">
                <span className="text-muted-foreground">Model</span>
                <span className="font-mono font-semibold">{model.name}</span>
              </div>
            )}
            {model ? <TierSlider tiers={model.tiers} value={tier} onChange={setTier} minCpu={runtime?.min_cpu} minMemoryMB={runtime?.min_memory_mb} /> : <p className="text-sm text-muted-foreground">Loading tiers…</p>}
          </section>

          <section className="flex flex-col gap-3">
            <div><h3 className="text-sm font-medium">Environment variables</h3><p className="mt-1 text-xs text-muted-foreground">Copied from {parent.name}. Change what this branch needs, like its database. A secret left empty keeps {parent.name}’s value.</p></div>
            {vars.isError ? <p className="text-sm text-destructive">The variables couldn’t be loaded.</p> : !envReady ? <p className="text-sm text-muted-foreground">Loading variables…</p> : <>
              <EnvEditor rows={runRows} onChange={setRunRows} />
              <BuildVariables rows={buildRows} onChange={setBuildRows} />
            </>}
          </section>

          {parentVolumes.length > 0 && (
            <section className="flex flex-col gap-3">
              <div><h3 className="text-sm font-medium">Volumes</h3><p className="mt-1 text-xs text-muted-foreground">The branch gets volumes of its own, at the same paths. It never shares {parent.name}’s.</p></div>
              {parentVolumes.map((v) => {
                const plan = plans[v.id] ?? initialPlan(v);
                return (
                  <div key={v.id} className="flex flex-col gap-3 border p-3">
                    <p className="text-sm"><span className="font-mono">/srv/{v.mount_path}</span><span className="text-muted-foreground"> · from {v.name}, {formatMemory(Math.round((v.used_bytes ?? 0) / 1048576))} stored</span></p>
                    <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]">
                      <div className="grid gap-1.5">
                        <Label htmlFor={`vol-data-${v.id}`}>Data</Label>
                        <Select value={plan.data} onValueChange={(d) => setPlan(v.id, { data: d as VolumePlan["data"] })}>
                          <SelectTrigger id={`vol-data-${v.id}`}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="empty">Empty data</SelectItem>
                            <SelectItem value="copy">Copy data</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`vol-name-${v.id}`}>Volume name</Label>
                        <Input id={`vol-name-${v.id}`} className="font-mono" value={volumeName(v, plan)} onChange={(e) => setPlan(v.id, { name: e.target.value, nameEdited: true })} spellCheck={false} autoComplete="off" />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`vol-size-${v.id}`}>Size</Label>
                        <SizeInput id={`vol-size-${v.id}`} value={plan.size} unit={plan.unit} onValue={(size) => setPlan(v.id, { size })} onUnit={(unit) => setPlan(v.id, { unit })} />
                      </div>
                    </div>
                    {plan.data === "copy" && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Needs at least {formatMemory(copyFloorMB(v))}. Files are copied while {parent.name} keeps running, so a database’s files may not match each other. Stop {parent.name} first for a clean copy of a database.
                      </p>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {network && (
            <section className="flex items-start justify-between gap-4 border p-3">
              <div>
                <Label htmlFor="branch-network">Join {network.name}</Label>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">The branch can then reach every service on this network, including {parent.name}’s databases.</p>
              </div>
              <Switch id="branch-network" checked={joinNetwork} onCheckedChange={setJoinNetwork} />
            </section>
          )}

          {problems.length > 0 && <ul className="flex flex-col gap-1 text-xs text-destructive">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!valid || create.isPending} onClick={() => create.mutate()}>{create.isPending && <Loader2 className="animate-spin" />}Create and deploy</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
