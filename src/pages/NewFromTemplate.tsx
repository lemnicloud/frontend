import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useParams } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, Copy, ExternalLink, Layers, Loader2, Rocket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { availableCredits, currentUser, pb, type Model } from "@/lib/pb";
import { formatCpu, formatMemory, serviceNameMax, suggestRange, toServiceName } from "@/lib/format";
import { isPasswordField } from "@/lib/operation-fields";
import { serviceOperationLink } from "@/lib/operation-url";
import { computeProblem, defaultPlacement, recommendedPlacement, remainingLimits, storageProblem, tierFits } from "@/lib/service-plan";
import { initialInputs, inputOrder, inputProblem, isDeployStep, serviceOrder, templateNameProblem, templateServiceName, templateVolumeName, type ServiceTemplate } from "@/lib/service-templates";
import { listJournals, newJournal, removeJournal, saveJournal, serviceDone, TemplateRunError, TemplateRunner, TemplateStopped, withRunLock, type RunProgress, type Send, type TemplateJournal } from "@/lib/service-template-run";
import { useNamespaceServices } from "@/hooks/use-namespace-services";
import { useServiceTemplates } from "@/hooks/use-service-templates";
import { allRuntimes, ModelPicker, modelsInRegion, networkInRegion, RegionPicker, RuntimeIcon, runtimeMinimum, TierSlider, useModels, useRegions } from "@/components/service-controls";
import { EmptyPanel, HostLine, Money, PageHeader } from "@/components/console";
import { SelectionCard } from "@/components/selection-card";
import { TemplateInputs } from "@/components/template-inputs";
import { RepositoryPicker, useRepositoryChoice } from "@/components/repository-choice";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useNetworks } from "@/pages/Networks";
import { SizeInput, toMB, useVolumes, type Unit } from "@/pages/Volumes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

// Creates several connected services from a template (docs/service-templates.md).

type RuntimeOption = Model["runtimes"][number];
const send: Send = (path, options) => pb.send(path, options as Parameters<typeof pb.send>[1]);

/** A template's runtimes in a region, or undefined when one is missing or can't be set up. */
function templateRuntimes(template: ServiceTemplate, models: Model[]) {
  const offered = allRuntimes(models);
  const found: Record<string, RuntimeOption> = {};
  for (const [key, service] of Object.entries(template.services)) {
    const runtime = offered.find((r) => r.slug === service.runtime);
    const needsActions = template.steps.some((step) => !isDeployStep(step) && step.on === key);
    const unanswered = Object.entries(runtime?.required_envs ?? {}).some(([name, v]) => !v.default && !service.env?.[name]);
    // A runtime that builds code needs its start command; the repository is asked for.
    if (!runtime || (!runtime.application && !runtime.example_entrypoint) || (needsActions && !runtime.rpc) || unanswered || !defaultPlacement(models, runtime.id, minimum(service, runtime))) return undefined;
    found[key] = runtime;
  }
  return found;
}
const minimum = (service: ServiceTemplate["services"][string], runtime: RuntimeOption) => ({ min_cpu: runtime.min_cpu, min_memory_mb: Math.max(runtime.min_memory_mb ?? 0, service.min_memory_mb ?? 0) });
const recommendationText = (r: { min_cpu?: number; min_memory_mb?: number }) => `${runtimeMinimum(r)}${r.min_memory_mb ? " of memory" : ""}`;
const serviceLabel = (template: ServiceTemplate, key: string) => template.services[key].label ?? key;

export function NewFromTemplatePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/new/template" });
  const namespace = useNamespace(ns);
  const account = currentUser()?.id ?? "";
  const nsId = namespace.data?.id;
  const [active, setActive] = useState<{ runner: TemplateRunner; resumed: boolean }>();
  const [unfinished, setUnfinished] = useState<TemplateJournal[]>([]);
  const refresh = () => setUnfinished(nsId && account ? listJournals(account, nsId) : []);
  useEffect(refresh, [nsId, account, active]);

  return (
    <div className="min-w-0 w-full p-4 sm:p-6">
      {active ? (
        <TemplateProgress key={active.runner.journal.id} ns={ns} runner={active.runner} resumed={active.resumed} onClose={() => setActive(undefined)} />
      ) : (
        <>
          <Button variant="ghost" size="sm" className="mb-6 -ml-2 w-fit" asChild><Link to="/ns/$ns/services" params={{ ns }}><ArrowLeft />Services</Link></Button>
          <PageHeader className="mb-8" title="Use a template" description="Create an application with everything it needs, already connected." />
          {unfinished.map((journal) => (
            <div key={journal.id} className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-warning/40 bg-warning/10 p-4 text-sm">
              <p>{journal.removing ? "Deleting" : "Setting up"} <span className="font-mono">{journal.name}</span> ({journal.template.title}) isn’t finished.</p>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => { removeJournal(journal); refresh(); }}>Dismiss</Button>
                <Button size="sm" onClick={() => setActive({ runner: new TemplateRunner({ journal, send, save: saveJournal }), resumed: true })}>{journal.removing ? "Continue deleting" : "Continue setup"}</Button>
              </div>
            </div>
          ))}
        </>
      )}
      {/* Kept while a run is open, so a refused one returns to what was typed. */}
      <div hidden={!!active}>
        <TemplateForm ns={ns} onStart={(runner) => setActive({ runner, resumed: false })} />
      </div>
    </div>
  );
}

function TemplateForm({ ns, onStart }: { ns: string; onStart: (runner: TemplateRunner) => void }) {
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const me = currentUser();
  const models = useModels();
  const regions = useRegions();
  const templates = useServiceTemplates();
  const networks = useNetworks(nsId);
  const volumes = useVolumes(nsId);
  const services = useNamespaceServices(nsId);
  const usage = useNamespaceUsage(nsId);

  const [regionId, setRegionId] = useState("");
  const [picked, setPicked] = useState("");
  const [name, setName] = useState("");
  const [networkId, setNetworkId] = useState("");
  const [tiers, setTiers] = useState<Record<string, string>>({});
  const [sizes, setSizes] = useState<Record<string, { value: string; unit: Unit }>>({});
  const [inputs, setInputs] = useState<Record<string, Record<string, string>>>({});
  const [sources, setSources] = useState<Record<string, SourceState>>({});
  const filled = useMemo(() => Object.fromEntries((templates.data ?? []).map((t) => [t.name, initialInputs(t)])), [templates.data]);

  const regionList = (regions.data ?? []).filter((r) => models.data?.some((m) => m.region?.id === r.id));
  const region = regionList.find((r) => r.id === regionId) ?? regionList[0];
  const regionModels = modelsInRegion(models.data, region?.id);
  const available = (templates.data ?? []).flatMap((template) => {
    const runtimes = templateRuntimes(template, regionModels);
    return runtimes ? [{ template, runtimes }] : [];
  });
  const { template, runtimes } = available.find((t) => t.template.name === picked) ?? available[0] ?? {};

  const header = regionList.length > 1 && region && (
    <FormCard title="Region" description="Everything in the template runs here.">
      <RegionPicker regions={regionList} value={region.id} onChange={setRegionId} />
    </FormCard>
  );
  if (models.isLoading || regions.isLoading || templates.isLoading || namespace.isLoading) return <Skeleton className="h-72" />;
  if (models.isError || regions.isError || templates.isError || namespace.isError) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border p-4 text-sm">Templates couldn’t be loaded.<Button size="sm" variant="outline" onClick={() => { void models.refetch(); void regions.refetch(); void templates.refetch(); void namespace.refetch(); }}>Retry</Button></div>;
  if (!template || !runtimes || !region) return <div className="grid gap-5">{header}<EmptyPanel icon={Layers} title="No templates available" description={!templates.data?.length ? "There’s nothing to choose from yet." : regionList.length > 1 ? "Nothing in this region has what a template needs. Try another region." : "The applications that templates use aren’t available yet."} /></div>;

  const values = { ...filled[template.name], ...inputs[template.name] };
  const planned = serviceOrder(template).map((key) => {
    const service = template.services[key];
    const runtime = runtimes[key];
    const min = minimum(service, runtime);
    const recommended = { min_cpu: service.recommended_cpu, min_memory_mb: service.recommended_memory_mb };
    const options = regionModels.filter((m) => m.runtimes.some((r) => r.id === runtime.id)).flatMap((model) => model.tiers.filter((t) => tierFits(t, min)).map((tier) => ({ model, tier })));
    const placement = options.find((o) => o.tier.id === tiers[key]) ?? recommendedPlacement(regionModels, runtime.id, min, recommended)!;
    const size = sizes[key] ?? (service.volume_mb ? { value: String(service.volume_mb), unit: "MB" as Unit } : { value: "1", unit: "GB" as Unit });
    return { key, service, runtime, min, recommended, options, placement, size, sizeMB: service.volume ? toMB(size.value, size.unit) : 0, name: templateServiceName(name || "my-app", service) };
  });
  const sum = (pick: (p: (typeof planned)[number]) => number) => planned.reduce((total, p) => total + pick(p), 0);
  const perHour = sum((p) => p.placement.tier.credits_per_hour);
  const left = remainingLimits(usage.data);
  const regionNetworks = (networks.data ?? []).filter((n) => networkInRegion(n, region.id));
  const network = regionNetworks.find((n) => n.id === networkId);
  const nameProblem = name ? templateNameProblem(template, name, { services: (services.data ?? []).map((s) => s.name), volumes: (volumes.data ?? []).map((v) => v.name), networks: (networks.data ?? []).map((n) => n.name) }, !network) : "";
  const loaded = services.isSuccess && volumes.isSuccess && networks.isSuccess && usage.isSuccess;

  const problem = (() => {
    if (!me?.approved) return "Confirm your email before creating services.";
    if (namespace.data?.writers && !me.superadmin && !namespace.data.writers.includes(me.id)) return "You can view this namespace but not create services in it.";
    if (!name) return "Choose a name.";
    if (nameProblem) return nameProblem;
    for (const key of inputOrder(template)) {
      const wrong = inputProblem(template.inputs[key], values[key] ?? "");
      if (wrong) return wrong;
    }
    for (const p of planned) if (!p.runtime.application) {
      const source = sources[sourceKey(template, p.key)];
      if (!source || source.problem) return source?.problem || "Choose a repository.";
    }
    if (planned.some((p) => p.service.volume && !p.sizeMB)) return "Set the size of each volume.";
    if (!loaded) return services.isError || volumes.isError || networks.isError || usage.isError ? "This namespace’s limits couldn’t be checked. Reload the page." : "Checking limits…";
    if (!network && left.networks === 0) return "This namespace has no private networks left. Choose an existing one.";
    if (planned.some((p) => p.service.volume) && namespace.data?.kind !== "system" && availableCredits(namespace.data) <= 0) return "Add credits before creating this.";
    return computeProblem(left, sum((p) => p.placement.tier.cpu), sum((p) => p.placement.tier.memory_mb)) || storageProblem(left, sum((p) => p.sizeMB));
  })();

  const start = () => {
    if (problem || !nsId || !me) return;
    const journal = newJournal({
      account: me.id,
      namespace: nsId,
      name,
      template,
      network: network ? { reuse: network } : { ip_range: suggestRange((networks.data ?? []).map((n) => n.ip_range)), region: region.id },
      services: Object.fromEntries(planned.map((p) => [p.key, {
        name: p.name,
        runtime: p.runtime.id,
        tier: p.placement.tier.id,
        type: p.runtime.private ? ("private" as const) : p.runtime.default_port ? ("web" as const) : ("worker" as const),
        ...(p.runtime.application ? {} : { source: { ...sources[sourceKey(template, p.key)]!.fields, entrypoint: p.runtime.example_entrypoint, ...(p.runtime.default_port ? { port: p.runtime.default_port } : {}) } }),
        defaults: Object.fromEntries(Object.entries(p.runtime.required_envs ?? {}).flatMap(([key, v]) => (v.default && !p.service.env?.[key] ? [[key, { value: v.default, secret: v.secret }]] : []))),
        ...(p.service.volume ? { volume: { name: templateVolumeName(p.name), pool: p.placement.model.pool, size_mb: p.sizeMB, mount_path: p.runtime.required_mount_path || "data" } } : {}),
      }])),
    });
    const answers = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, isPasswordField(template.inputs[key]) ? value : value.trim()]));
    saveJournal(journal);
    onStart(new TemplateRunner({ journal, send, inputs: answers, save: saveJournal }));
  };

  return (
    <form className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]" onSubmit={(e) => { e.preventDefault(); start(); }}>
      <div className="flex min-w-0 flex-col gap-5">
        {header}
        <FormCard title="Template" description="What to create.">
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Template">
            {available.map((t) => (
              <SelectionCard key={t.template.name} selected={t.template.name === template.name} onClick={() => setPicked(t.template.name)} icon={<RuntimeIcon runtime={t.runtimes[t.template.open?.service ?? Object.keys(t.runtimes)[0]]} className="size-8" />} label={t.template.title} description={t.template.description} />
            ))}
          </div>
        </FormCard>
        <FormCard title="Details" description={`What ${template.title} needs to know. The rest is set up for you.`}>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="template-name">Name</Label>
              <Input id="template-name" className="font-mono" value={name} onChange={(e) => setName(toServiceName(e.target.value, serviceNameMax))} placeholder="my-app" aria-invalid={!!nameProblem} aria-describedby="template-name-help" autoFocus spellCheck={false} />
              <p id="template-name-help" className={nameProblem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{nameProblem || "Used for the services and in the public address."}</p>
            </div>
            <TemplateInputs key={template.name} template={template} values={values} onChange={(key, value) => setInputs((old) => ({ ...old, [template.name]: { ...old[template.name], [key]: value } }))} />
          </div>
        </FormCard>
        {planned.filter((p) => !p.runtime.application).map((p) => (
          <TemplateSource key={sourceKey(template, p.key)} ns={ns} nsId={nsId} idPrefix={`${p.key}-`} label={serviceLabel(template, p.key)} onChange={(state) => setSources((old) => ({ ...old, [sourceKey(template, p.key)]: state }))} />
        ))}
        <details className="group border bg-card">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-5 text-sm hover:bg-muted/30">
            <span className="font-medium">Resources</span>
            <span className="text-xs text-muted-foreground">{planned.length} services · {formatCpu(sum((p) => p.placement.tier.cpu))} · {formatMemory(sum((p) => p.placement.tier.memory_mb))} · <span className="underline underline-offset-4 group-open:hidden">Change</span><span className="hidden underline underline-offset-4 group-open:inline">Hide</span></span>
          </summary>
          <div className="divide-y border-t">
            {planned.map((p) => (
              <div key={p.key} className="grid gap-4 p-5">
                <div className="flex min-w-0 items-center gap-2.5"><RuntimeIcon runtime={p.runtime} className="size-5 shrink-0" /><span className="text-sm font-medium">{serviceLabel(template, p.key)}</span><span className="min-w-0 truncate font-mono text-xs text-muted-foreground">{p.name}</span></div>
                <div className="grid gap-5">
                  <div className="grid gap-2">
                    <div className="text-sm font-medium">Model</div>
                    <ModelPicker
                      models={regionModels}
                      value={p.placement.model.id}
                      onChange={(id) => {
                        const next = recommendedPlacement(regionModels.filter((m) => m.id === id), p.runtime.id, p.min, p.recommended);
                        if (next) setTiers((old) => ({ ...old, [p.key]: next.tier.id }));
                      }}
                      unavailable={(m) => (p.options.some((o) => o.model.id === m.id) ? undefined : m.runtimes.some((r) => r.id === p.runtime.id) ? `No tier with the ${runtimeMinimum(p.min)} ${p.runtime.name} needs` : `Not available for ${p.runtime.name}`)}
                    />
                  </div>
                  <div className="grid gap-3">
                    <TierSlider tiers={p.placement.model.tiers} value={p.placement.tier.id} onChange={(id) => setTiers((old) => ({ ...old, [p.key]: id }))} minCpu={p.min.min_cpu} minMemoryMB={p.min.min_memory_mb} />
                    {runtimeMinimum(p.recommended) && <p className={tierFits(p.placement.tier, p.recommended) ? "text-xs text-muted-foreground" : "text-xs text-warning"}>{tierFits(p.placement.tier, p.recommended) ? `${recommendationText(p.recommended)} or more is recommended.` : `Below the recommended ${recommendationText(p.recommended)}. It may run slowly or stop.`}</p>}
                  </div>
                  {p.service.volume && (
                    <div className="grid gap-1.5 sm:max-w-xs">
                      <Label htmlFor={`size-${p.key}`}>Storage</Label>
                      <SizeInput id={`size-${p.key}`} value={p.size.value} unit={p.size.unit} onValue={(value) => setSizes((old) => ({ ...old, [p.key]: { ...p.size, value } }))} onUnit={(unit) => setSizes((old) => ({ ...old, [p.key]: { ...p.size, unit } }))} />
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div className="grid gap-1.5 p-5">
              <Label htmlFor="template-network">Private network</Label>
              <Select value={network?.id ?? "new"} onValueChange={(id) => setNetworkId(id === "new" ? "" : id)}>
                <SelectTrigger id="template-network" className="w-full sm:w-80"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New network</SelectItem>
                  {regionNetworks.map((n) => <SelectItem key={n.id} value={n.id}><span className="font-mono">{n.name}</span></SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">The services reach each other privately here.</p>
            </div>
          </div>
        </details>
      </div>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
        <div className="border border-primary/30 bg-primary/5 p-5">
          <p className="text-sm font-medium">Estimated compute cost</p>
          <div className="mt-4 flex flex-wrap items-baseline gap-2"><Money amount={perHour * 720} className="text-4xl" /><span className="text-sm text-muted-foreground">/ month</span></div>
          <dl className="mt-5 grid gap-2 border-t border-primary/15 pt-4 text-xs">
            {planned.map((p) => <div key={p.key} className="flex justify-between gap-3"><dt className="text-muted-foreground">{serviceLabel(template, p.key)}</dt><dd><Money amount={p.placement.tier.credits_per_hour * 720} /></dd></div>)}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Based on 720 hours (30 days) of continuous running. Storage is billed separately by data stored.</p>
        </div>
        <div className="grid gap-2">
          <Button size="lg" type="submit" disabled={!!problem}><Rocket />Create {template.title}</Button>
          <p className="text-xs text-muted-foreground">{problem || "Keep this tab open until setup finishes."}</p>
        </div>
      </aside>
    </form>
  );
}

type SourceState = { problem: string; fields: Record<string, unknown> };
const sourceKey = (template: ServiceTemplate, key: string) => `${template.name}:${key}`;

/** The repository a service built from code deploys, chosen as on the new service page. */
function TemplateSource({ ns, nsId, idPrefix, label, onChange }: { ns: string; nsId?: string; idPrefix: string; label: string; onChange: (state: SourceState) => void }) {
  const choice = useRepositoryChoice(nsId);
  const fields = choice.fields();
  const signature = JSON.stringify(fields);
  useEffect(() => onChange({ problem: choice.problem, fields }), [choice.problem, signature]);
  return (
    <FormCard title="Repository" description={`${label} deploys this repository. You can change it later in the service’s settings.`}>
      <RepositoryPicker ns={ns} nsId={nsId} choice={choice} idPrefix={idPrefix} />
    </FormCard>
  );
}

function FormCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <Card className="min-w-0"><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent>{children}</CardContent></Card>;
}

type Phase = "working" | "asking" | "failed" | "elsewhere" | "done" | "removing" | "removed";

export function TemplateProgress({ ns, runner, resumed, onClose }: { ns: string; runner: TemplateRunner; resumed: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { journal } = runner;
  const { template } = journal;
  const [phase, setPhase] = useState<Phase>(journal.removing ? "removing" : "working");
  const [progress, setProgress] = useState<RunProgress>({ label: "Getting ready" });
  const [error, setError] = useState<TemplateRunError>();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [asked, setAsked] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [left, setLeft] = useState<string[]>([]);
  const [url, setUrl] = useState("");
  const stop = useRef<AbortController>(undefined);
  const busy = phase === "working" || phase === "removing";
  runner.onProgress(setProgress);

  useBlocker({
    shouldBlockFn: () => busy && !window.confirm("Setup isn’t finished. If you leave, it stops here and you can continue it later from Use template."),
    enableBeforeUnload: () => busy,
  });

  const openName = template.open && journal.services[template.open.service];
  const refreshLists = () => { for (const key of ["services", "volumes", "networks", "usage", "cells", "deployments"]) void qc.invalidateQueries({ queryKey: [key] }); };

  const work = async (next: Phase, job: () => Promise<void>) => {
    setPhase(next);
    setError(undefined);
    stop.current?.abort();
    const controller = new AbortController();
    stop.current = controller;
    runner.setSignal(controller.signal);
    try {
      if (!(await withRunLock(journal.id, job)) && !controller.signal.aborted) setPhase("elsewhere");
    } catch (e) {
      if (e instanceof TemplateStopped || controller.signal.aborted) return;
      const failure = e instanceof TemplateRunError ? e : new TemplateRunError(e instanceof Error ? e.message : "Something went wrong.");
      if (failure.rolledBack) removeJournal(journal);
      setError(failure);
      setPhase("failed");
    } finally {
      refreshLists();
    }
  };
  const finish = async () => {
    await runner.run();
    if (openName && template.open) {
      const service = await send<{ url?: string }>(`/api/collections/services/records/${openName.id}`, { method: "GET" }).catch(() => undefined);
      setUrl((service?.url ?? "").replace(/\/+$/, ""));
    }
    removeJournal(journal);
    setPhase("done");
  };
  const ask = () => {
    const keys = runner.remainingInputs();
    const fresh = initialInputs(template);
    setAsked(keys);
    setAnswers(Object.fromEntries(keys.map((key) => [key, runner.inputValue(key) ?? fresh[key]])));
    return keys;
  };
  const resume = async () => {
    await runner.settle();
    if (ask().length) setPhase("asking");
    else await finish();
  };
  const remove = async () => {
    const rest = await runner.deleteCreated();
    if (!rest.length) removeJournal(journal);
    setLeft(rest);
    setPhase("removed");
  };
  // Started from a timer, so an effect that is set up twice still starts one run.
  useEffect(() => {
    const timer = setTimeout(() => void (journal.removing ? work("removing", remove) : work("working", resumed ? resume : finish)));
    return () => {
      clearTimeout(timer);
      stop.current?.abort();
    };
  }, []);
  // A failure may come from what was typed, so the details the remaining steps use can change.
  useEffect(() => { if (phase === "failed" && !error?.rolledBack) ask(); }, [phase, error]);

  const answerProblem = asked.map((key) => inputProblem(template.inputs[key], answers[key] ?? "")).find(Boolean) ?? "";
  const go = () => {
    runner.setInputs(Object.fromEntries(asked.map((key) => [key, isPasswordField(template.inputs[key]) ? answers[key] : answers[key].trim()])));
    void work("working", finish);
  };
  const created = useMemo(() => [...Object.values(journal.services).flatMap((s) => [...(s.attempted ? [s.name] : []), ...(s.volume?.attempted ? [s.volume.name] : [])]), ...(!journal.network.reused && journal.network.attempted ? [`${journal.network.name} (private network)`] : [])], [journal, phase]);
  const failedService = journal.services[error?.service ?? progress.service ?? template.open?.service ?? Object.keys(journal.services)[0]];
  const passwords = inputOrder(template).filter((key) => isPasswordField(template.inputs[key]));
  const host = url.replace(/^https:\/\//, "");
  const openLink = template.open && host ? serviceOperationLink(host, template.open.path) : undefined;

  const title = { working: `Setting up ${template.title}`, asking: `Continue setting up ${template.title}`, failed: error?.rolledBack ? `${template.title} wasn’t created` : "Setup stopped", elsewhere: "Setup is open in another tab", done: `${template.title} is ready`, removing: "Removing", removed: left.length ? "Some of it is still there" : "Removed" }[phase];
  const description = {
    working: "Keep this tab open until it finishes. This can take a few minutes.",
    asking: "A few details are needed again to go on.",
    failed: error?.rolledBack ? "Nothing was left behind. Change the details and try again." : "What’s already done is kept. Retry continues from here.",
    elsewhere: "Only one tab can run this setup. Go back to that tab, or close it and try again here.",
    done: "Everything is running and connected.",
    removing: "Keep this tab open until it finishes.",
    removed: left.length ? "These couldn’t be removed. Something else may be using them." : "Everything this setup created is gone.",
  }[phase];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title={title} description={description} />

      {(phase === "working" || phase === "removing" || phase === "asking" || (phase === "failed" && !error?.rolledBack) || phase === "done") && (
        <ul className="divide-y border bg-card" aria-live="polite">
          {Object.entries(journal.services).map(([key, service]) => {
            const current = busy && (progress.service === key || (!progress.service && key === Object.keys(journal.services)[0]));
            const failed = phase === "failed" && failedService === service;
            const done = phase === "done" || (phase !== "removing" && !current && serviceDone(journal, key));
            return (
              <li key={key} className="flex min-w-0 items-center gap-3 p-4">
                <span className="grid size-5 shrink-0 place-items-center" aria-hidden>{current ? <Loader2 className="size-4 animate-spin text-primary" /> : failed ? <AlertTriangle className="size-4 text-destructive" /> : done ? <Check className="size-4 text-primary" /> : <span className="size-1.5 bg-muted-foreground/40" />}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{serviceLabel(template, key)}</span><span className="block truncate font-mono text-xs text-muted-foreground">{service.name}</span></span>
                <span className="shrink-0 text-right text-xs text-muted-foreground">{current ? `${progress.label}…` : failed ? "Stopped" : phase === "done" ? "Running" : done ? "Set up" : "Waiting"}</span>
              </li>
            );
          })}
        </ul>
      )}

      {phase === "failed" && error && <div role="alert" className="flex items-start gap-2 border border-destructive/40 bg-destructive/5 p-4 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" /><span>{error.message}</span></div>}

      {(phase === "asking" || (phase === "failed" && !error?.rolledBack)) && (
        <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (!answerProblem) go(); }}>
          {asked.length > 0 && <div className="border bg-card p-5"><TemplateInputs template={template} keys={asked} values={answers} replaced={resumed && phase === "asking"} onChange={(key, value) => setAnswers((old) => ({ ...old, [key]: value }))} /></div>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!!answerProblem}>{phase === "asking" ? "Continue setup" : "Retry"}</Button>
            <Button type="button" variant="outline" asChild><Link to="/ns/$ns/services/$service/$tab" params={{ ns, service: failedService.name, tab: "actions" }}>Finish by hand</Link></Button>
            {created.length > 0 && <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}><Trash2 />Delete what was created</Button>}
          </div>
        </form>
      )}

      {phase === "elsewhere" && <div className="flex gap-2"><Button onClick={() => void (journal.removing ? work("removing", remove) : work("working", resume))}>Try again</Button><Button variant="outline" onClick={onClose}>Back</Button></div>}
      {((phase === "failed" && error?.rolledBack) || (phase === "removed" && !left.length)) && <div><Button onClick={onClose}>Back to templates</Button></div>}
      {phase === "removed" && left.length > 0 && <><ul className="border bg-card p-4 font-mono text-sm">{left.map((item) => <li key={item}>{item}</li>)}</ul><div className="flex gap-2"><Button onClick={() => setConfirming(true)}>Try again</Button><Button variant="outline" onClick={onClose}>Back to templates</Button></div></>}

      {phase === "done" && (
        <div className="grid gap-5">
          <dl className="grid gap-4 border bg-card p-5 text-sm">
            {host && <div className="grid gap-1"><dt className="text-xs text-muted-foreground">Address</dt><dd><HostLine host={host} href={url} label="public address" /></dd></div>}
            {inputOrder(template).filter((key) => !isPasswordField(template.inputs[key]) && runner.inputValue(key)).map((key) => <div key={key} className="grid gap-1"><dt className="text-xs text-muted-foreground">{template.inputs[key].label}</dt><dd className="break-words">{runner.inputValue(key)}</dd></div>)}
            {passwords.map((key) => <div key={key} className="grid gap-1"><dt className="text-xs text-muted-foreground">{template.inputs[key].label}</dt><dd>{runner.inputValue(key) ? <SecretLine label={template.inputs[key].label} value={runner.inputValue(key)!} /> : "Shown before setup was interrupted. It can’t be shown again."}</dd></div>)}
          </dl>
          {passwords.some((key) => runner.inputValue(key)) && <p className="text-xs text-muted-foreground">Save the password now. It can’t be shown again after you leave this page.</p>}
          <div className="flex flex-wrap gap-2">
            {openLink && <Button asChild><a href={openLink} target="_blank" rel="noopener noreferrer">{template.open!.label}<ExternalLink /></a></Button>}
            <Button variant="outline" asChild><Link to="/ns/$ns/services" params={{ ns }}>Go to services</Link></Button>
          </div>
        </div>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete what was created?</DialogTitle>
            <DialogDescription>This deletes the services and all data in their volumes. It can’t be undone.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 overflow-auto border p-3 font-mono text-sm">{created.map((item) => <li key={item} className="break-all">{item}</li>)}</ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { setConfirming(false); void work("removing", remove); }}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SecretLine({ label, value }: { label: string; value: string }) {
  const [shown, setShown] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      toast.error("Couldn’t copy. Use Show to copy it yourself.");
    }
  };
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="min-w-0 break-all font-mono">{shown ? value : "••••••••••••"}</span>
      <Button type="button" size="sm" variant="ghost" aria-label={`${shown ? "Hide" : "Show"} ${label}`} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</Button>
      <Button type="button" size="sm" variant="ghost" aria-label={`Copy ${label}`} onClick={() => void copy()}><Copy className="size-3.5" />Copy</Button>
    </span>
  );
}
