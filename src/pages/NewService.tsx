import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, GitBranch, Globe, KeyRound, Loader2, Rocket, Workflow } from "lucide-react";
import { toast } from "sonner";
import { pb, type Service } from "@/lib/pb";
import { formatCpu, formatMemory, parseRepo, toServiceName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace } from "@/pages/Overview";
import { privateName, useNetworks } from "@/pages/Networks";
import { allRuntimes, CellStepper, EnvEditor, envPayload, ModelPicker, NetworkSelect, RuntimeIcon, RuntimePicker, TierSlider, useModels, usePlatformInfo, type EnvRow } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

const DNS_LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function NewServicePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/new" });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const namespace = useNamespace(ns);
  const models = useModels();
  const info = usePlatformInfo();
  const networks = useNetworks(namespace.data?.id);

  const [repoUrl, setRepoUrl] = useState("");
  const [ref, setRef] = useState("main");
  const [workDir, setWorkDir] = useState("");
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [entrypoint, setEntrypoint] = useState("");
  const [port, setPort] = useState("3000");
  const [modelId, setModelId] = useState("");
  const [tier, setTier] = useState("");
  const [runtime, setRuntime] = useState("");
  const [cells, setCells] = useState(1);
  const [env, setEnv] = useState<EnvRow[]>([]);
  const [networkId, setNetworkId] = useState("");

  const repo = parseRepo(repoUrl);
  // The name follows the repository until the user edits it.
  useEffect(() => {
    if (!nameTouched && repo) setName(toServiceName(repo.name));
  }, [repo?.name, nameTouched]);

  // The runtime comes first; models are the ones that offer it, and tiers belong to a model.
  const runtimes = allRuntimes(models.data);
  const selectedRuntime = runtimes.find((r) => r.id === runtime);
  const offers = (m: { runtimes: { id: string }[] }) => m.runtimes.some((r) => r.id === runtime);
  const model = models.data?.find((m) => m.id === modelId);
  useEffect(() => {
    if (!runtime && runtimes.length) setRuntime(runtimes[0].id);
  }, [runtimes, runtime]);
  useEffect(() => {
    if (!runtime || (model && offers(model))) return;
    const next = models.data?.find(offers);
    if (next) setModelId(next.id);
  }, [models.data, model, runtime]);
  useEffect(() => {
    if (model && !model.tiers.some((t) => t.id === tier)) setTier(model.tiers[0]?.id ?? "");
  }, [model, tier]);

  // An empty port means a background worker: no URL, no inbound traffic.
  const isWeb = port.trim() !== "";
  const portNumber = Number(port);
  const portValid = !isWeb || (Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535);
  const nameValid = DNS_LABEL.test(name);
  const selectedTier = model?.tiers.find((t) => t.id === tier);
  const host = isWeb && name && info.data?.services_domain ? `${name}.${info.data.services_domain}` : "";
  const network = networks.data?.find((n) => n.id === networkId);

  // The first thing still missing, shown under the Deploy button.
  const missing = !repo
    ? "Add a repository URL."
    : !nameValid
      ? "Choose a valid name."
      : !entrypoint.trim()
        ? "Set an entrypoint."
        : !portValid
          ? "Use a port between 1 and 65535."
          : !selectedRuntime
            ? "Pick a runtime."
            : !selectedTier
              ? "Pick a tier."
              : "";
  const ready = !missing && !!namespace.data;

  const create = useMutation({
    mutationFn: async () => {
      const svc = await pb.collection("services").create<Service>({
        namespace: namespace.data!.id,
        name,
        type: isWeb ? "web" : "worker",
        repo_url: repoUrl.trim(),
        ref: ref.trim() || "main",
        root_dir: workDir.trim().replace(/^\/+/, ""),
        entrypoint: entrypoint.trim(),
        port: isWeb ? portNumber : 0,
        tier,
        runtime,
        cell_count: cells,
        network: networkId,
      });
      if (env.some((r) => r.key.trim())) {
        await pb.send(`/api/services/${svc.id}/env`, { method: "PUT", body: envPayload(env) });
      }
      await pb.send(`/api/services/${svc.id}/deploy`, { method: "POST", body: {} });
      return svc;
    },
    onSuccess: (svc) => {
      qc.invalidateQueries({ queryKey: ["services"] });
      toast.success(`Deploying ${svc.name}`);
      navigate({ to: "/ns/$ns/services/$service", params: { ns, service: svc.name } });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      const field = Object.keys(data)[0];
      toast.error(field ? data[field].message : e.message);
    },
  });

  return (
    <div className="mx-auto w-full max-w-6xl p-6">
      <div className="mb-8">
        <h1 className="text-2xl">New service</h1>
        <p className="mt-1 text-muted-foreground">
          Deploy a git repository to <span className="font-mono text-foreground">{ns}</span>.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Section title="Repository" description="Public git https url. For a private repository, include an access token.">
            <div className="flex flex-col gap-4">
              <div className="relative">
                <GitBranch className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-11 pl-9 font-mono"
                  placeholder="https://username:secret@host/repo.git"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  aria-label="Repository URL"
                  aria-invalid={!!repoUrl.trim() && !repo}
                  spellCheck={false}
                  autoComplete="off"
                  autoFocus
                />
              </div>
              {repo ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border bg-muted/40 px-3 py-2 text-sm">
                  <Check className="size-4 text-success" />
                  <span className="text-muted-foreground">{repo.host}</span>
                  <span className="font-mono">{repo.path}</span>
                  {repo.hasCredentials && (
                    <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <KeyRound className="size-3.5" /> Uses an access token
                    </span>
                  )}
                </div>
              ) : (
                repoUrl.trim() !== "" && <p className="text-sm text-destructive">Enter an https:// URL that points to a repository.</p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="ref">Branch or tag</Label>
                  <Input id="ref" className="font-mono" value={ref} onChange={(e) => setRef(e.target.value)} spellCheck={false} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="workdir">Working directory</Label>
                  <Input id="workdir" className="font-mono" placeholder="/" value={workDir} onChange={(e) => setWorkDir(e.target.value)} spellCheck={false} />
                </div>
              </div>
            </div>
          </Section>

          <Section title="Name" description="Lowercase letters, digits and dashes. Web services are served at this subdomain.">
            <div className="flex flex-col gap-2">
              <Input
                className="font-mono"
                value={name}
                onChange={(e) => {
                  setNameTouched(true);
                  setName(toServiceName(e.target.value));
                }}
                placeholder="my-app"
                aria-label="Service name"
                aria-invalid={!!name && !nameValid}
              />
              {host && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-mono text-foreground">https://{host}</span>
                </p>
              )}
            </div>
          </Section>

          <Section title="Runtime" description="What your code runs on.">
            {models.isLoading ? (
              <Skeleton className="h-28" />
            ) : runtimes.length ? (
              <RuntimePicker runtimes={runtimes} value={runtime} onChange={setRuntime} />
            ) : (
              <p className="text-sm text-muted-foreground">No runtimes are available yet. Contact your administrator.</p>
            )}
          </Section>

          <Section title="Entrypoint" description="The command that starts your service, run from the working directory.">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
              <div className="grid gap-1.5">
                <Label htmlFor="entry">Command</Label>
                <Input id="entry" className="font-mono" placeholder={selectedRuntime?.example_entrypoint || "./start.sh"} value={entrypoint} onChange={(e) => setEntrypoint(e.target.value)} spellCheck={false} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="port">Port</Label>
                <Input
                  id="port"
                  className="font-mono"
                  inputMode="numeric"
                  placeholder="None"
                  value={port}
                  onChange={(e) => setPort(e.target.value.replace(/\D/g, "").slice(0, 5))}
                  aria-invalid={!portValid}
                />
              </div>
            </div>
            <div className={cn("mt-4 flex items-start gap-3 border p-3 text-sm transition-colors", isWeb ? "border-primary/40 bg-primary/5" : "bg-muted/40")}>
              {isWeb ? <Globe className="mt-0.5 size-4 shrink-0 text-primary" /> : <Workflow className="mt-0.5 size-4 shrink-0" />}
              <div>
                <div className="font-medium">{isWeb ? "Web service" : "Worker"}</div>
                <div className="text-muted-foreground">
                  {isWeb ? (
                    <>
                      Receives HTTPS traffic on <span className="font-mono text-foreground">$PORT</span>. Leave the port empty for a background worker.
                    </>
                  ) : (
                    "Runs in the background with no public URL, for queue consumers, bots and scheduled work."
                  )}
                </div>
              </div>
            </div>
          </Section>

          <Section title="Tier" description="The resources each cell gets. Scale out by adding cells.">
            {models.isLoading ? (
              <Skeleton className="h-40" />
            ) : !models.data?.length ? (
              <p className="text-sm text-muted-foreground">No capacity is available yet. Contact your administrator.</p>
            ) : (
              <div className="flex flex-col gap-6">
                <div className="grid gap-2">
                  <div className="font-medium">Model</div>
                  <ModelPicker
                    models={models.data}
                    value={modelId}
                    onChange={setModelId}
                    unavailable={(m) => (runtime && !offers(m) ? `Not available for ${selectedRuntime?.name ?? "this runtime"}` : undefined)}
                  />
                </div>
                <Separator />
                <TierSlider tiers={model?.tiers ?? []} value={tier} onChange={setTier} />
                <Separator />
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Cells</div>
                    <div className="text-sm text-muted-foreground">Identical copies of your service{isWeb ? ", with traffic balanced across them" : ""}.</div>
                  </div>
                  <CellStepper value={cells} onChange={setCells} />
                </div>
              </div>
            )}
          </Section>

          <Section title="Private network" description="Lets this service reach other services in the network by name." optional>
            {networks.data?.length ? (
              <div className="flex flex-col gap-2">
                <NetworkSelect networks={networks.data} value={networkId} onChange={setNetworkId} />
                {network && (
                  <p className="text-sm text-muted-foreground">
                    Reachable at <span className="font-mono text-foreground">{privateName(name || "my-app", network.name)}</span> from the network's other services.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                This namespace has no networks.{" "}
                <Link to="/ns/$ns/networks" params={{ ns }} className="text-foreground underline underline-offset-4">
                  Create one
                </Link>{" "}
                to connect services privately.
              </p>
            )}
          </Section>

          <Section title="Environment variables" description="Available to your service at startup. Secrets are write-only." optional>
            <EnvEditor rows={env} onChange={setEnv} />
          </Section>
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Card className="gap-4">
            <CardHeader>
              <CardTitle className="font-mono">{name || "my-app"}</CardTitle>
              <CardDescription>{isWeb ? "Web service" : "Worker"}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
                <Row label="Source">{repo ? <span className="font-mono">{repo.path}</span> : "—"}</Row>
                <Row label="Branch">
                  <span className="font-mono">{ref || "main"}</span>
                </Row>
                {host && (
                  <Row label="URL">
                    <span className="font-mono text-xs leading-5">{host}</span>
                  </Row>
                )}
                {network && (
                  <Row label="Network">
                    <span className="font-mono">{network.name}</span>
                  </Row>
                )}
                <Row label="Runtime">
                  {selectedRuntime ? (
                    <span className="inline-flex items-center gap-1.5">
                      <RuntimeIcon runtime={selectedRuntime} className="size-4" />
                      {selectedRuntime.name}
                    </span>
                  ) : (
                    "—"
                  )}
                </Row>
                <Row label="Model">{model?.name ?? "—"}</Row>
                <Row label="Tier">
                  <span className="font-mono">
                    {cells} × {selectedTier?.name ?? "—"}
                  </span>
                </Row>
                {selectedTier && (
                  <Row label="Total">
                    <span className="font-mono text-xs leading-5">
                      {formatCpu(selectedTier.cpu * cells)} · {formatMemory(selectedTier.memory_mb * cells)}
                    </span>
                  </Row>
                )}
              </dl>
              <Separator />
              <Button size="lg" className="w-full" disabled={!ready || create.isPending} onClick={() => create.mutate()}>
                {create.isPending ? <Loader2 className="animate-spin" /> : <Rocket />}
                Deploy
              </Button>
              <p className="text-xs text-muted-foreground">{missing || "Your service goes live as each cell becomes healthy."}</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Section({ title, description, optional, children }: { title: string; description: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-baseline gap-2">
          {title}
          {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate">{children}</dd>
    </>
  );
}
