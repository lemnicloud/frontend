import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { pb, type Model, type Service } from "@/lib/pb";
import { DocsLink, runtimeDocsPath } from "@/components/docs-link";
import { allRuntimes, findTier, RuntimeIcon, RuntimeSpotlight, runtimeMinimum, tierFits, useModels } from "@/components/service-controls";
import { SelectionCard } from "@/components/selection-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type RuntimeOption = Model["runtimes"][number];

export type RuntimeChoice = {
  runtime: RuntimeOption;
  /** Why the service can't move to it; "" when it can. */
  problem: string;
  /** What the service runs now, which stays in the list but can't be picked. */
  current: boolean;
};

/**
 * The runtimes the service can move to, in the operator's order. An application can't be a
 * runtime change, so applications are left out; a runtime the tier is too small for, or that
 * lacks On-demand for an On-demand service, is offered with the reason it can't be picked.
 */
export function runtimeChoices(models: Model[] | undefined, service: Service): RuntimeChoice[] {
  const placed = findTier(models, service.tier);
  if (!placed) return [];
  return placed.model.runtimes
    .filter((runtime) => !runtime.application)
    .map((runtime) => {
      let problem = "";
      if (runtime.required_mount_path) problem = `${runtime.name} keeps its data on a volume, so a service can't change to it.`;
      else if (!tierFits(placed.tier, runtime)) problem = `This runtime needs at least ${runtimeMinimum(runtime)}.`;
      else if (service.ondemand && !runtime.ondemand) problem = "This runtime doesn't support On-demand.";
      return { runtime, problem, current: runtime.id === service.runtime };
    });
}

export type RuntimeChangeDraft = { entrypoint: string; build_script: string; compiled: boolean; target_binary: string };

/**
 * What a runtime change saves: the new runtime, the commands the user reviewed, and compiled
 * only when the new runtime publishes one. The rest of the service is left alone.
 */
export function runtimeChangeBody(runtime: RuntimeOption, draft: RuntimeChangeDraft) {
  const compiled = !!draft.compiled && !!runtime.compiled_default;
  return {
    runtime: runtime.id,
    entrypoint: draft.entrypoint.trim(),
    build_script: draft.build_script.trim(),
    compiled,
    target_binary: compiled ? draft.target_binary.trim() : "",
  };
}

/** The runtime cards of the dialog: icon, name and version, with the current one marked. */
export function RuntimeCards({ choices, value, onChange }: { choices: RuntimeChoice[]; value: string; onChange: (id: string) => void }) {
  const chosen = choices.find((c) => c.runtime.id === value);
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-1.5" role="radiogroup" aria-label="Runtime">
        {choices.map((c) => (
          <SelectionCard
            key={c.runtime.id}
            layout="inline"
            selected={value === c.runtime.id}
            disabled={c.current || !!c.problem}
            onClick={() => onChange(c.runtime.id)}
            icon={<RuntimeIcon runtime={c.runtime} className="size-7 shrink-0" />}
            label={
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="truncate">{c.runtime.name}</span>
                {c.runtime.version && <span className="font-mono text-xs text-muted-foreground">{c.runtime.version}</span>}
              </span>
            }
          />
        ))}
      </div>
      {chosen && (
        <RuntimeSpotlight runtime={chosen.runtime} docs={runtimeDocsPath(chosen.runtime)}>
          <p className="text-sm text-muted-foreground">
            {chosen.current ? "The service runs this runtime now." : `The next deploy builds the service on ${chosen.runtime.name}.`}
          </p>
        </RuntimeSpotlight>
      )}
      {choices.some((c) => c.problem) && (
        <ul className="grid gap-1 text-xs text-muted-foreground">
          {choices.filter((c) => c.problem).map((c) => (
            <li key={c.runtime.id}>{c.runtime.name}: {c.problem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function message(e: any) {
  const data = e?.response?.data ?? {};
  const field = Object.keys(data)[0];
  return field ? data[field].message : (e?.response?.message ?? e.message);
}

/** Deploys a saved runtime change, so it doesn't sit until the next deploy. */
export function DeploySaved({ service, label = "Deploy" }: { service: Service; label?: string }) {
  const qc = useQueryClient();
  const deploy = useMutation({
    mutationFn: () => pb.send(`/api/services/${service.id}/deploy`, { method: "POST", body: {} }),
    onSuccess: () => {
      toast.success("Deploying");
      void qc.invalidateQueries({ queryKey: ["deployments"] });
      void qc.invalidateQueries({ queryKey: ["service"] });
    },
    onError: (e: any) => toast.error(message(e)),
  });
  return (
    <button type="button" className="inline-flex items-center gap-1 font-medium hover:underline disabled:opacity-60" onClick={() => deploy.mutate()} disabled={deploy.isPending}>
      {deploy.isPending ? <Loader2 className="size-3 animate-spin" /> : <Rocket className="size-3" />}
      {label}
    </button>
  );
}

/** The runtime field: what the cells run, then a saved change waiting for its deploy. */
export function ServiceRuntime({ service, models }: { service: Service; models: Model[] | undefined }) {
  const runtimes = allRuntimes(models);
  const release = service.expand?.release;
  const deployed = release?.runtime ?? "";
  const running = runtimes.find((r) => r.id === deployed) ?? runtimes.find((r) => r.id === service.runtime);
  const saved = runtimes.find((r) => r.id === service.runtime);
  const pending = !!deployed && deployed !== service.runtime;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
      <RuntimeIcon runtime={running} className="size-4 shrink-0" />
      {running?.name ?? "—"}
      {release?.runtime_version_string && <span className="font-mono text-xs text-muted-foreground">{release.runtime_version_string}</span>}
      {runtimeDocsPath(running) && <DocsLink path={runtimeDocsPath(running)!} topic={running!.name} className="ml-1" />}
      {pending && (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden>→</span>
          <span className="text-foreground">{saved?.name ?? "—"}</span>
          {saved?.version && <span className="font-mono">{saved.version}</span>}
          <span>on next deploy</span>
          <DeploySaved service={service} />
        </span>
      )}
    </span>
  );
}

/**
 * Moves a service to another runtime. The name, address, domains, variables, volumes and
 * history stay; the next deploy builds the service on the new runtime.
 */
export function ChangeRuntimeDialog({ ns, service, open, onOpenChange }: { ns: string; service: Service; open: boolean; onOpenChange: (open: boolean) => void }) {
  const qc = useQueryClient();
  const models = useModels();
  const choices = runtimeChoices(models.data, service);
  const [target, setTarget] = useState(service.runtime);
  const [entrypoint, setEntrypoint] = useState(service.entrypoint);
  const [buildScript, setBuildScript] = useState(service.build_script ?? "");
  const [compiled, setCompiled] = useState(!!service.compiled);
  const [targetBinary, setTargetBinary] = useState(service.target_binary ?? "");
  useEffect(() => {
    if (!open) return;
    setTarget(service.runtime);
    setEntrypoint(service.entrypoint);
    setBuildScript(service.build_script ?? "");
    setCompiled(!!service.compiled);
    setTargetBinary(service.target_binary ?? "");
  }, [open, service.runtime, service.entrypoint, service.build_script, service.compiled, service.target_binary]);

  const choice = choices.find((c) => c.runtime.id === target);
  const next = choice?.runtime;
  const changing = !!next && target !== service.runtime && !choice.problem;
  const change = useMutation({
    mutationFn: async (deploy: boolean) => {
      if (!next) throw new Error("Choose a runtime.");
      await pb.collection("services").update(service.id, runtimeChangeBody(next, { entrypoint, build_script: buildScript, compiled, target_binary: targetBinary }));
      if (deploy) await pb.send(`/api/services/${service.id}/deploy`, { method: "POST", body: {} });
      return deploy;
    },
    onSuccess: (deployed) => {
      void qc.invalidateQueries({ queryKey: ["service"] });
      void qc.invalidateQueries({ queryKey: ["env", service.id] });
      void qc.invalidateQueries({ queryKey: ["deployments"] });
      toast.success(deployed ? `Changed to ${next?.name}. Deploying now.` : `Changed to ${next?.name}. The next deploy uses it.`);
      onOpenChange(false);
    },
    onError: (e: any, deployed) => {
      // The runtime is saved before the deploy is requested, so a refused deploy leaves it saved.
      if (deployed) {
        void qc.invalidateQueries({ queryKey: ["service"] });
        void qc.invalidateQueries({ queryKey: ["deployments"] });
        toast.error(`Changed to ${next?.name}, saved. ${message(e)}`);
        onOpenChange(false);
        return;
      }
      toast.error(message(e));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !change.isPending && onOpenChange(o)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-8">Change runtime<DocsLink path="services/changing-the-runtime/" topic="Change runtime" /></DialogTitle>
          <DialogDescription>
            The service keeps its name, address, domains, variables, volumes and history. The next deploy builds it on the new runtime.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <RuntimeCards choices={choices} value={target} onChange={setTarget} />
          <div className="grid gap-1.5">
            <Label htmlFor="change-runtime-start">Start command</Label>
            <Input id="change-runtime-start" className="font-mono" value={entrypoint} onChange={(e) => setEntrypoint(e.target.value)} placeholder={next?.example_entrypoint} />
            <p className="text-xs text-muted-foreground">The command normally changes with the runtime. Check it before deploying.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="change-runtime-build">Build command</Label>
            <Textarea id="change-runtime-build" className="min-h-24 bg-muted/20 font-mono text-sm" value={buildScript} onChange={(e) => setBuildScript(e.target.value)} placeholder={next?.example_build_script} spellCheck={false} />
          </div>
          {next?.compiled_default ? (
            <div className="grid gap-1.5 border p-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={compiled} onCheckedChange={(v) => setCompiled(!!v)} />
                Publish a compiled binary
              </label>
              {compiled && <Input className="font-mono" value={targetBinary} onChange={(e) => setTargetBinary(e.target.value)} placeholder={next.target_binary_example} aria-label="Binary path" />}
            </div>
          ) : (
            !!service.compiled && (
              <p className="flex items-start gap-2 border p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {next?.name ?? "This runtime"} doesn't publish a compiled binary, so compiled is turned off with this change.
              </p>
            )
          )}
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <AlertTriangle className="size-3.5 shrink-0" />
            The build cache still holds the old runtime's files. <Link to="/ns/$ns/storage" params={{ ns }} hash="build-caches" className="font-medium text-foreground hover:underline">Clear cache</Link> if the first build misbehaves.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={change.isPending}>Cancel</Button>
          <Button variant="outline" onClick={() => change.mutate(false)} disabled={!changing || change.isPending}>Change only</Button>
          <Button onClick={() => change.mutate(true)} disabled={!changing || change.isPending}>
            {change.isPending && <Loader2 className="animate-spin" />}
            Change and deploy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
