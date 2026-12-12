import { finishServiceSetup, type PendingServiceSetup } from "@/lib/service-setup";
import { AdditionalPortsEditor, PrimaryPortInput, portsProblem } from "@/components/service-ports";
import { CreationRoutesEditor } from "@/components/creation-routes";
import { creationRoutesProblem, creationStepTitles, ownServiceTarget, saveCreationRoutes, type CreationRoute } from "@/lib/service-traffic";
import { DocsLink, runtimeDocsPath } from "@/components/docs-link";
import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { demoServiceName, forgetDemoDraft } from "@/lib/demo-draft";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { postInstallKey } from "@/components/service-operations";
import { AlertTriangle, ArrowLeft, ArrowRight, Box, Check, FileCode2, HardDrive, Network as NetworkIcon, Settings2, GitBranch, Globe, KeyRound, Loader2, Package, Rocket, Search, Workflow } from "lucide-react";
import { toast } from "sonner";
import { pb, currentUser, serviceHost, type AdditionalPort, type Model, type Service, type Volume } from "@/lib/pb";
import { RepositorySource } from "@/components/git-credentials";
import { GitHubSource } from "@/components/github-source";
import { SourceProviderCards } from "@/components/source-provider";
import { useGitHubConnections, type GitHubSelection } from "@/lib/github";
import { formatCpu, formatMemory, formatStorage, parseRepo, SERVICE_NAME, serviceNameMax, toServiceName, toVolumeName, VOLUME_NAME } from "@/lib/format";
import { HostLine, Money, PageHeader } from "@/components/console";
import { cn } from "@/lib/utils";
import { LazyCodeEditor } from "@/components/lazy-code-editor";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { privateName, useNetworks } from "@/pages/Networks";
import { SizeInput, toMB, useVolumes, useVolumesRealtime, type Unit } from "@/pages/Volumes";
import { allRuntimes, applyRequired, BuildVariables, CellStepper, EnvReference, EnvEditor, envPayload, ModelPicker, NetworkSelect, networkInRegion, RegionLabel, RegionPicker, RuntimeIcon, RuntimePicker, RuntimeSpotlight, runtimeMinimum, runtimeRequirementText, tierFits, useModels, usePlatformInfo, useRegions, useRuntimeRequirementCheck, TierSlider, type CellCount, type EnvRow } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Deploy your own code on a runtime or configure a packaged application.

/** Well-known listeners from 1025 to 9999. A new service should not land on one of these. */
const reservedPorts = new Set([
  1080, 1099, 1194, 1433, 1434, 1521, 1723, 1812, 1813, 1883, 2049, 2082, 2083, 2086, 2087, 2095, 2096, 2181, 2222, 2375, 2376, 2379, 2380,
  2483, 2484, 3000, 3001, 3050, 3128, 3260, 3306, 3307, 3389, 3478, 3690, 4000, 4040, 4200, 4369, 4444, 4500, 4567, 4848, 5000, 5001, 5060, 5061,
  5222, 5223, 5269, 5353, 5355, 5432, 5433, 5555, 5601, 5671, 5672, 5984, 5985, 5986, 6379, 6380, 6443, 6697, 6969, 7000, 7001, 7070, 7199, 7474,
  7687, 8000, 8005, 8008, 8009, 8010, 8042, 8060, 8069, 8161, 8181, 8200, 8222, 8333, 8443, 8500, 8529, 8530, 8600, 8686, 8761, 8834, 8880, 8883,
  8888, 8983, 9000, 9001, 9042, 9090, 9092, 9093, 9100, 9160, 9200, 9300, 9418, 9443, 9999,
  ...Array.from({ length: 11 }, (_, i) => 5900 + i), // VNC
  ...Array.from({ length: 64 }, (_, i) => 6000 + i), // X11
  ...Array.from({ length: 10 }, (_, i) => 6660 + i), // IRC
  ...Array.from({ length: 9 }, (_, i) => 6881 + i), // BitTorrent
  ...Array.from({ length: 11 }, (_, i) => 8080 + i),
]);

function randomServicePort() {
  for (;;) {
    const port = 1025 + Math.floor(Math.random() * (9999 - 1025 + 1));
    if (!reservedPorts.has(port)) return String(port);
  }
}

type Kind = "runtime" | "application";
type SourceMode = "repository" | "editor";

// Persistent storage for the new service: none, a new volume, or an unattached one.
type VolumeMode = "none" | "new" | "existing";

export function NewServicePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/new" });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const namespace = useNamespace(ns);
  const models = useModels();
  const regions = useRegions();
  const info = usePlatformInfo();
  const networks = useNetworks(namespace.data?.id);
  const volumes = useVolumes(namespace.data?.id);
  useVolumesRealtime(namespace.data?.id);
  const usage = useNamespaceUsage(namespace.data?.id);
  // Code deployed from the landing page's demo, claimed after sign-in (docs/landing-demo.md).
  const draft = useLocation({ select: (l) => l.state.demoDraft });
  const takenNames = useQuery({
    queryKey: ["services", namespace.data?.id, "names"],
    enabled: !!draft && !!namespace.data,
    queryFn: () => pb.collection("services").getFullList<Pick<Service, "name">>({ filter: pb.filter("namespace = {:n}", { n: namespace.data!.id }), fields: "name" }),
  });

  const [repoUrl, setRepoUrl] = useState("");
  const [gitSecret, setGitSecret] = useState("");
  const [sourceMode, setSourceMode] = useState<SourceMode>("repository");
  const [provider, setProvider] = useState<"github" | "git">("git");
  const [githubSelection, setGithubSelection] = useState<GitHubSelection | null>(null);
  const providerTouched = useRef(false);
  const refTouched = useRef(false);
  const githubConnections = useGitHubConnections(namespace.data?.id);
  const githubReady = !!githubConnections.data?.items.some((connection) => connection.live);
  const [sourceFilename, setSourceFilename] = useState("");
  const [sourceCode, setSourceCode] = useState("");
  const editorTouched = useRef(false);
  const [ref, setRef] = useState("master");
  const [workDir, setWorkDir] = useState("");
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [entrypoint, setEntrypoint] = useState("");
  const entrypointTouched = useRef(false);
  const entrypointRuntime = useRef<string | undefined>(undefined);
  const [additionalPorts, setAdditionalPorts] = useState<AdditionalPort[]>([]);
  const [routes, setRoutes] = useState<CreationRoute[]>([]);
  const me = currentUser();
  const canConfigureTraffic = !!me?.approved && (!!me.superadmin || !!namespace.data?.admins?.includes(me.id));
  // Your own code gets one random port for this form, off the well-known listeners. Only
  // namespace admins choose a port; everyone else gets the platform's default, 3000.
  const [randomPort] = useState(randomServicePort);
  const suggestedPort = canConfigureTraffic ? randomPort : "3000";
  const [port, setPort] = useState(suggestedPort);
  const [publicHTTP, setPublicHTTP] = useState(true);
  const [regionId, setRegionId] = useState("");
  const [modelId, setModelId] = useState("");
  const [tier, setTier] = useState("");
  const [runtime, setRuntime] = useState(() => draft?.runtime ?? "");
  const [stayCurrent, setStayCurrent] = useState(true);
  const [catalogFilter, setCatalogFilter] = useState("");
  const [scale, setScale] = useState<CellCount>(1);
  const cells = scale === "ondemand" ? 1 : scale;
  const [env, setEnv] = useState<EnvRow[]>([]);
  const [buildEnv, setBuildEnv] = useState<EnvRow[]>([]);
  const [networkId, setNetworkId] = useState("");
  const [ignoreRequirements, setIgnoreRequirements] = useState(false);
  const [kind, setKind] = useState<Kind>("runtime");
  const [buildScript, setBuildScript] = useState("");
  const [compiled, setCompiled] = useState(false);
  const [targetBinary, setTargetBinary] = useState("");
  const [volumeMode, setVolumeMode] = useState<VolumeMode>("none");
  const [volumeName, setVolumeName] = useState("");
  const [volumeNameTouched, setVolumeNameTouched] = useState(false);
  const [volumeSize, setVolumeSize] = useState("1");
  const [volumeUnit, setVolumeUnit] = useState<Unit>("GB");
  const [volumeId, setVolumeId] = useState("");
  const [mountPath, setMountPath] = useState("data");

  // GitHub is the default when the integration is available and the namespace has a live
  // connection; otherwise plain Git is.
  useEffect(() => {
    if (providerTouched.current || refTouched.current || repoUrl.trim() || githubSelection || !githubConnections.data) return;
    setProvider(githubConnections.data.available && githubConnections.data.items.some((c) => c.live) ? "github" : "git");
  }, [githubConnections.data]);
  useEffect(() => {
    if (provider === "github") setRef("");
  }, [provider]);

  const repo = parseRepo(repoUrl);
  // The name follows the repository until the user edits it. A GitHub selection names the
  // service directly; synthesizing a Git URL for it would leak into the Git form.
  useEffect(() => {
    if (nameTouched) return;
    if (provider === "github" && githubSelection) {
      setName(toServiceName(githubSelection.fullName.split("/").slice(1).join("/") || githubSelection.fullName, serviceNameMax));
    } else if (repo) {
      setName(toServiceName(repo.name, serviceNameMax));
    }
  }, [provider, githubSelection, repo?.name, nameTouched]);

  // The region comes first: runtimes are built per region, so the region's tier groups decide
  // which runtimes and applications are offered. Then the runtime, then a model that offers it,
  // and a tier of that model.
  const regionList = (regions.data ?? []).filter((r) => models.data?.some((m) => m.region?.id === r.id));
  const region = regionList.find((r) => r.id === regionId) ?? regionList[0];
  const inRegion = (m: Model) => m.region?.id === region?.id;
  const regionModels = (models.data ?? []).filter(inRegion);
  const everything = allRuntimes(regionModels);
  const runtimes = everything.filter((r) => !r.application);
  const applications = everything.filter((r) => r.application);
  const choices = kind === "application" ? applications : runtimes;
  const selectedRuntime = choices.find((r) => r.id === runtime);
  const requirementText = runtimeRequirementText(selectedRuntime?.requirements, (slug) => everything.find((item) => item.slug === slug)?.name || slug);
  const requirementCheck = useRuntimeRequirementCheck(namespace.data?.id, networkId, selectedRuntime?.requirements);
  const isApp = kind === "application";
  const hasEditorTemplate = !!selectedRuntime?.example_source_filename && !!selectedRuntime?.example_source_code;
  const fixedMount = selectedRuntime?.required_mount_path ?? "";
  // Each runtime starts from its own variables. Switching drops whatever was typed for the previous one.
  useEffect(() => {
    if (!selectedRuntime) return;
    setEnv(applyRequired([], selectedRuntime.required_envs));
  }, [selectedRuntime?.id]);
  useEffect(() => {
    setIgnoreRequirements(false);
  }, [selectedRuntime?.id]);
  const offers = (m: { runtimes: { id: string }[] }) => m.runtimes.some((r) => r.id === runtime);
  // A model suits the runtime when it offers it and has a tier at least the runtime's minimum.
  const suits = (m: Model) => offers(m) && m.tiers.some((t) => tierFits(t, selectedRuntime));
  const model = regionModels.find((m) => m.id === modelId);
  // A runtime picked before the page opened (from the landing demo) starts in the first region
  // that offers it. Its home region is known only once the models and the regions have both
  // loaded — they are separate queries and resolve in either order — and switching to it is a
  // state update that renders a commit later. Until that commit lands, the draft's runtime
  // looks missing from the (still default) region's list, which is not the same as gone.
  const draftApplied = useRef(false);
  const draftRegionApplied = useRef(false);
  const draftHomeRegionId = draft?.runtime
    ? regionList.find((r) => (models.data ?? []).some((m) => m.region?.id === r.id && m.runtimes.some((rt) => rt.id === draft.runtime)))?.id
    : undefined;
  useEffect(() => {
    if (draftRegionApplied.current || !models.data || !regions.data || !draft?.runtime) return;
    draftRegionApplied.current = true;
    if (draftHomeRegionId) setRegionId(draftHomeRegionId);
  }, [models.data, regions.data]);
  // Switching between runtimes and applications picks the first of the other list.
  // Nothing is picked before the models and the regions have both loaded, and not while a
  // demo draft naming a runtime that's still offered is waiting to be applied, so a runtime
  // chosen up front survives the load instead of being replaced by the first choice.
  useEffect(() => {
    if (!models.data || !regions.data) return;
    if (draft && !draftApplied.current && draftHomeRegionId !== undefined) return;
    if (!choices.some((r) => r.id === runtime)) setRuntime(choices[0]?.id ?? "");
  }, [models.data, regions.data, choices, runtime, draft, draftHomeRegionId]);
  // A new service starts with the runtime's listeners and path routes. Its own
  // primary port is still the default destination for everything else.
  useEffect(() => {
    const defaults = selectedRuntime?.default_additional_ports ?? [];
    setAdditionalPorts(defaults.map((port, index) => ({ slot: index + 1, port: port.port, label: port.label ?? "" })));
    setRoutes(defaults.flatMap((port, index) => (port.routes ?? []).map((route) => ({
      path: route.path,
      target: ownServiceTarget,
      target_port: index + 1,
      exact: !!route.exact,
      strip_path: !!route.strip_path,
    }))));
    setPublicHTTP(true);
    const own = selectedRuntime?.default_port ? String(selectedRuntime.default_port) : "";
    setPort(isApp ? own : own || suggestedPort);
  }, [isApp, selectedRuntime?.id, suggestedPort]);
  // Each runtime owns the starter file for the editor. Changing runtimes starts from that
  // runtime's example rather than carrying code written for a different language.
  useEffect(() => {
    if (!selectedRuntime || selectedRuntime.application) return;
    setSourceFilename(selectedRuntime.example_source_filename ?? "");
    setSourceCode(selectedRuntime.example_source_code ?? "");
    setBuildScript(selectedRuntime.example_build_script_prefill ? selectedRuntime.example_build_script ?? "" : "");
    editorTouched.current = false;
    if (!selectedRuntime.example_source_filename || !selectedRuntime.example_source_code) {
      setSourceMode("repository");
      if (sourceMode === "editor") {
        setTargetBinary("");
      }
    } else if (sourceMode === "editor") {
      setTargetBinary(selectedRuntime.target_binary_example_editor ?? "");
    }
  }, [selectedRuntime?.id]);
  // A runtime's example command is the starting value for both repository and
  // editor sources. Typing replaces it; switching runtimes starts from the new
  // example. The placeholder keeps the hint when the field is cleared.
  useEffect(() => {
    if (!selectedRuntime || selectedRuntime.application) return;
    if (entrypointRuntime.current !== selectedRuntime.id) {
      entrypointRuntime.current = selectedRuntime.id;
      entrypointTouched.current = false;
    }
    if (entrypointTouched.current) return;
    setEntrypoint(sourceMode === "editor" ? selectedRuntime.example_entrypoint_editor ?? "" : selectedRuntime.example_entrypoint ?? "");
  }, [selectedRuntime?.id, sourceMode]);
  useEffect(() => {
    if (!selectedRuntime || selectedRuntime.application) {
      setCompiled(false);
      return;
    }
    setCompiled(!!selectedRuntime.compiled_default);
  }, [selectedRuntime?.id]);

  const selectSourceMode = (mode: SourceMode) => {
    if (mode === sourceMode) return;
    setSourceMode(mode);
    setEntrypoint(mode === "editor" ? selectedRuntime?.example_entrypoint_editor ?? "" : selectedRuntime?.example_entrypoint ?? "");
    setTargetBinary(mode === "editor" ? selectedRuntime?.target_binary_example_editor ?? "" : "");
  };
  useBlocker({
    shouldBlockFn: () => editorTouched.current && !window.confirm("Discard your source edits?"),
    enableBeforeUnload: () => editorTouched.current,
  });
  // Choosing a runtime the current model doesn't suit switches to the first model in the region
  // that does, or, when none does, at least to one that offers it.
  useEffect(() => {
    if (!models.data || !region || !runtime || (model && suits(model))) return;
    const next = regionModels.find(suits) ?? (model && offers(model) ? undefined : regionModels.find(offers));
    if (next) setModelId(next.id);
  }, [models.data, model, runtime, selectedRuntime, region?.id]);
  useEffect(() => {
    if (!model) return;
    const ok = model.tiers.filter((t) => tierFits(t, selectedRuntime));
    if (!ok.some((t) => t.id === tier)) setTier(ok[0]?.id ?? "");
  }, [model, tier, selectedRuntime]);

  // Applications usually keep state, so they start with a new volume; your code starts without.
  useEffect(() => {
    setVolumeMode(isApp ? "new" : "none");
  }, [isApp]);
  // A new volume is named after the service until the user edits it.
  useEffect(() => {
    if (!volumeNameTouched) setVolumeName(name ? toVolumeName(`${name}-data`) : "");
  }, [name, volumeNameTouched]);
  // Only an unattached volume of the chosen model can be attached.
  const freeVolumes = (volumes.data ?? []).filter((v) => !v.service && v.desired_state !== "deleted" && v.pool === model?.pool);
  const existingVolume = freeVolumes.find((v) => v.id === volumeId);
  useEffect(() => {
    if (volumeId && !existingVolume) setVolumeId("");
  }, [volumeId, existingVolume]);
  const volumeSizeMB = toMB(volumeSize, volumeUnit);
  const volumeNameTaken = !!volumes.data?.some((v) => v.name === volumeName);
  const hasVolume = volumeMode !== "none";
  // A service with a volume runs one cell.
  useEffect(() => {
    if (hasVolume) setScale(previous => previous === "ondemand" ? previous : 1);
  }, [hasVolume]);

  // A demo draft fills in everything up to the size. It runs after the effects above, which
  // reset the source, build script, ports and volume when the runtime is set, so it wins.
  const [draftJump, setDraftJump] = useState(false);
  useEffect(() => {
    if (!draft || draftApplied.current || !models.data || !regions.data || !takenNames.data) return;
    // The switch to the draft runtime's home region is queued but hasn't rendered yet, so
    // the runtime isn't in this region's list yet. Wait for that commit instead of judging
    // the draft gone: this effect runs once, so a premature verdict is permanent.
    if (draftHomeRegionId && region?.id !== draftHomeRegionId) return;
    draftApplied.current = true;
    if (selectedRuntime?.id !== draft.runtime) {
      toast.error("The demo's runtime is not available right now.");
      return;
    }
    setKind("runtime");
    setSourceMode("editor");
    setSourceFilename(draft.source_filename);
    setSourceCode(draft.source_code);
    setBuildScript(draft.build_script);
    setEntrypoint(draft.entrypoint);
    entrypointTouched.current = true;
    setCompiled(false);
    setTargetBinary("");
    setPublicHTTP(true);
    setPort(suggestedPort);
    setVolumeMode("none");
    setName(demoServiceName(takenNames.data.map((s) => s.name)));
    setNameTouched(true);
    editorTouched.current = true;
    setDraftJump(true);
  }, [draft, models.data, regions.data, takenNames.data, selectedRuntime?.id, draftHomeRegionId, region?.id]);

  // Keep the listener value when switching to a worker, so toggling HTTP back on
  // restores it. Packaged applications determine their own exposure type.
  const defaultPort = isApp ? String(selectedRuntime?.default_port || "") : suggestedPort;
  const listenerPort = canConfigureTraffic ? port : defaultPort;
  const hasPort = (isApp || publicHTTP) && listenerPort.trim() !== "";
  const isPrivate = hasPort && isApp && !!selectedRuntime?.private;
  const isWeb = !isPrivate && (isApp ? hasPort : publicHTTP);
  const allowOndemand = !!(isWeb && selectedRuntime?.ondemand && region?.ondemand_available);
  const ondemand = allowOndemand && scale === "ondemand";
  useEffect(() => { if (!allowOndemand) setScale(previous => previous === "ondemand" ? 1 : previous); }, [allowOndemand]);
  const portNumber = Number(listenerPort);
  const hasTrafficStep = !isApp || (!selectedRuntime?.private && !!selectedRuntime?.default_port);
  const stepTitles = creationStepTitles(hasTrafficStep);
  const resourcesStep = hasTrafficStep ? 3 : 2;
  const computeStep = resourcesStep + 1;
  const portValid = (!isWeb && !hasPort) || (hasPort && Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535);
  const nameValid = SERVICE_NAME.test(name);
  const selectedTier = model?.tiers.find((t) => t.id === tier);
  // On-demand is priced as one cell awake a quarter of the time.
  const computeCells = ondemand ? cells / 4 : cells;
  const computePerHour = selectedTier ? selectedTier.credits_per_hour * computeCells : undefined;
  const computePerMonth = computePerHour === undefined ? undefined : computePerHour * 24 * 30;
  const host = isWeb && name && namespace.data ? serviceHost({ name, type: "web" }, namespace.data.slug, region?.services_domain) : "";
  // A service joins only a network in its region.
  const regionNetworks = (networks.data ?? []).filter((n) => networkInRegion(n, region?.id));
  const network = regionNetworks.find((n) => n.id === networkId);
  useEffect(() => {
    if (networkId && networks.data && !network) setNetworkId("");
  }, [networkId, networks.data, network]);
  const missingRequired = env.find((r) => r.required && !r.stored && !r.value.trim());

  // What the namespace has left under its limits, and what this service would take.
  const limits = usage.data?.limits;
  const used = usage.data?.used;
  const needCpu = selectedTier ? selectedTier.cpu * cells : 0;
  const needMemory = selectedTier ? selectedTier.memory_mb * cells : 0;
  const cpuLeft = limits?.cpu !== undefined && used ? Math.max(0, limits.cpu - used.cpu) : undefined;
  const memoryLeft = limits?.memory_mb !== undefined && used ? Math.max(0, limits.memory_mb - used.memory_mb) : undefined;
  const storageLeft = limits?.storage_mb !== undefined && used ? Math.max(0, limits.storage_mb - used.storage_mb) : undefined;

  // What each step still needs, shown by its Next button. The first one is shown under Deploy.
  const stepProblems = [
    (() => {
      if (!nameValid) return name.length > 0 && name.length < 3 ? "Use at least 3 characters for the name." : "Choose a valid name.";
      if (!selectedRuntime) return isApp ? "No applications are available yet." : "Pick a runtime.";
      return "";
    })(),
    (() => {
      if (!isApp && sourceMode === "repository" && provider === "github" && !githubSelection) return "Choose a repository.";
      if (!isApp && sourceMode === "repository" && provider === "git" && !repo) return "Add a repository URL.";
      if (!isApp && sourceMode === "repository" && provider === "git" && repo?.hasCredentials) return "Take the username and password out of the URL.";
      if (!isApp && sourceMode === "repository" && provider === "git" && repo?.transport === "ssh" && !gitSecret) return "Choose an SSH key for the repository.";
      if (!isApp && sourceMode === "editor" && (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(sourceFilename) || [".", "..", ".git"].includes(sourceFilename))) return "Choose a valid source filename.";
      if (!isApp && sourceMode === "editor" && !sourceCode) return "Add some code.";
      if (!isApp && sourceMode === "editor" && new TextEncoder().encode(sourceCode).length > 512000) return "Source code must be 512 KB or smaller.";
      if (!isApp && compiled && !targetBinary.trim()) return "Add the binary path.";
      if (!isApp && !entrypoint.trim()) return "Set an entrypoint.";
      return "";
    })(),
    ...(hasTrafficStep ? [(() => {
      if (!portValid) return "Use a port between 1 and 65535.";
      if (isWeb && canConfigureTraffic) {
        return portsProblem(portNumber, additionalPorts) || creationRoutesProblem(routes, additionalPorts);
      }
      return "";
    })()] : []),
    (() => {
      if (volumeMode === "new" && !VOLUME_NAME.test(volumeName)) return "Choose a valid volume name.";
      if (volumeMode === "new" && volumeNameTaken) return `A volume named ${volumeName} already exists.`;
      if (volumeMode === "new" && !volumeSizeMB) return "Set the volume's size.";
      if (volumeMode === "new" && storageLeft !== undefined && volumeSizeMB > storageLeft) return `This namespace has ${formatStorage(storageLeft)} of volume space left.`;
      if (volumeMode === "existing" && !existingVolume) return "Choose a volume to attach.";
      if (hasVolume && !mountPath.trim()) return "Choose where to mount the volume.";
      if (requirementText && !ignoreRequirements && requirementCheck.pending) return "Checking requirements…";
      if (requirementText && !ignoreRequirements && requirementCheck.failed) return "Runtime requirements could not be checked.";
      if (requirementText && !ignoreRequirements && requirementCheck.unmet) return requirementText;
      if (missingRequired) return `Set ${missingRequired.key}.`;
      return "";
    })(),
    (() => {
      if (!selectedTier) {
        const min = runtimeMinimum(selectedRuntime);
        return min ? `No tier has the ${min} this runtime needs.` : "Pick a tier.";
      }
      if (!tierFits(selectedTier, selectedRuntime)) return `This runtime needs at least ${runtimeMinimum(selectedRuntime)}.`;
      if (cpuLeft !== undefined && needCpu > cpuLeft + 1e-9) return `This namespace has ${formatCpu(cpuLeft)} left, and this needs ${formatCpu(needCpu)}.`;
      if (memoryLeft !== undefined && needMemory > memoryLeft) return `This namespace has ${formatMemory(memoryLeft)} of memory left, and this needs ${formatMemory(needMemory)}.`;
      return "";
    })(),
  ];
  const missing = stepProblems.find((problem) => problem) ?? "";
  const ready = !missing && !!namespace.data;

  // The page opens one step at a time. A step can be opened again once every step before it is filled in.
  const lastStep = stepTitles.length - 1;
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const goTo = (next: number) => {
    setStep(next);
    setReached((r) => Math.max(r, next));
    requestAnimationFrame(() => document.getElementById(`step-${next}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  // After a draft is applied, open Compute & scale, or the first earlier step that still needs something.
  useEffect(() => {
    if (!draftJump || stepProblems.includes("Checking requirements…")) return;
    setDraftJump(false);
    const blocked = stepProblems.findIndex((problem, i) => i < computeStep && !!problem);
    goTo(blocked === -1 ? computeStep : blocked);
  });
  const variableCount = env.filter((r) => r.key.trim()).length;
  const summaries = [
    [name, selectedRuntime?.name].filter(Boolean).join(" · "),
    isApp ? selectedRuntime?.entrypoint ?? "Application command" : [sourceMode === "editor" ? sourceFilename : provider === "github" ? githubSelection?.fullName ?? "" : repo ? `${repo.host}/${repo.path}` : "", entrypoint.trim()].filter(Boolean).join(" · "),
    ...(hasTrafficStep ? [isWeb ? [`Primary :${listenerPort}`, canConfigureTraffic && additionalPorts.length ? `${additionalPorts.length} additional ports` : "", canConfigureTraffic && routes.length ? `${routes.length} routes` : "Default route"].filter(Boolean).join(" · ") : "Worker · no public traffic"] : []),
    [volumeMode === "new" ? `Volume ${volumeName}` : volumeMode === "existing" && existingVolume ? `Volume ${existingVolume.name}` : "No volume", network ? `Network ${network.name}` : "", variableCount ? `${variableCount} ${variableCount === 1 ? "variable" : "variables"}` : ""].filter(Boolean).join(" · "),
    "",
  ];
  const stepProps = { titles: stepTitles, open: step, reached, problems: stepProblems, summaries, onOpen: goTo };

  const [pendingSetup, setPendingSetup] = useState<PendingServiceSetup>();
  const create = useMutation({
    mutationFn: async () => {
      if (pendingSetup) return finishServiceSetup(pendingSetup, pb.send.bind(pb));
      const svc = await pb.collection("services").create<Service>({
        namespace: namespace.data!.id,
        name,
        type: isPrivate ? "private" : isWeb ? "web" : "worker",
        // An application has no repository, and its command is its own (the backend sets it).
        ...(isApp
          ? {}
          : sourceMode === "editor"
            ? { source_filename: sourceFilename.trim(), source_code: sourceCode, build_script: buildScript.trim(), entrypoint: entrypoint.trim(), compiled, target_binary: compiled ? targetBinary.trim() : "" }
            : provider === "github"
              ? { git_provider: "github", git_installation: githubSelection?.installation ?? "", git_repo_id: githubSelection?.repoId ?? "", ref: ref.trim(), auto_deploy: true, root_dir: workDir.trim().replace(/^\/+/, ""), build_script: buildScript.trim(), entrypoint: entrypoint.trim(), compiled, target_binary: compiled ? targetBinary.trim() : "" }
              : { repo_url: repoUrl.trim(), git_secret: gitSecret, ref: ref.trim() || "master", root_dir: workDir.trim().replace(/^\/+/, ""), build_script: buildScript.trim(), entrypoint: entrypoint.trim(), compiled, target_binary: compiled ? targetBinary.trim() : "" }),
        ...(canConfigureTraffic ? { port: hasPort ? portNumber : 0, additional_ports: isWeb ? additionalPorts : [] } : {}),
        tier,
        runtime,
        stay_current: !!info.data?.stay_current_required || stayCurrent,
        cell_count: cells,
        ondemand,
        network: networkId,
      });
      // Configure routes before resources and deployment. A rejected route removes the
      // newly created service (and any routes already saved) so retrying is safe.
      if (isWeb && canConfigureTraffic && routes.length) {
        try {
          await saveCreationRoutes(svc.id, routes, (path, options) => pb.send(path, options));
        } catch (error) {
          await pb.collection("services").delete(svc.id).catch(() => {});
          throw error;
        }
      }
      // The volume goes on before the first deploy, so the first cell starts with it. If it
      // can't, the service is removed again rather than left half set up.
      if (hasVolume) {
        const mount = { service: svc.id, mount_path: (fixedMount || mountPath).trim() };
        try {
          if (volumeMode === "new") {
            await pb.collection("volumes").create<Volume>({ namespace: namespace.data!.id, name: volumeName, pool: model!.pool, size_mb: volumeSizeMB, ...mount });
          } else {
            await pb.collection("volumes").update(existingVolume!.id, mount);
          }
        } catch (e) {
          await pb.collection("services").delete(svc.id).catch(() => {});
          throw e;
        }
      }
      // An application has no build, so nothing typed for one before switching to it is sent.
      const vars = isApp ? env : [...env, ...buildEnv];
      const setup = { service: svc, environment: vars.some((r) => r.key.trim()) ? envPayload(vars) : undefined };
      setPendingSetup(setup);
      return finishServiceSetup(setup, pb.send.bind(pb));
    },
    onSuccess: (svc) => {
      editorTouched.current = false;
      // An unapproved account kept the landing demo's draft until now.
      if (draft) forgetDemoDraft();
      qc.invalidateQueries({ queryKey: ["services"] });
      qc.invalidateQueries({ queryKey: ["volumes"] });
      toast.success(`Deploying ${svc.name}`);
      if (selectedRuntime?.rpc) { try { sessionStorage.setItem(postInstallKey(svc.id), "pending"); } catch { /* Optional setup reminder. */ } }
      navigate({ to: "/ns/$ns/services/$service", params: { ns, service: svc.name } });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      const field = Object.keys(data)[0];
      toast.error(field ? data[field].message : e.message);
    },
  });

  const requirementNotice = requirementText && !requirementCheck.pending && (requirementCheck.unmet || requirementCheck.failed) ? (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2 border border-warning/40 bg-warning/10 px-3 py-2 text-sm" role="status">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
        <span>{requirementCheck.failed ? "Runtime requirements could not be checked." : requirementText}</span>
      </div>
      <label htmlFor="ignore-requirements" className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
        <Checkbox id="ignore-requirements" checked={ignoreRequirements} onCheckedChange={(checked) => setIgnoreRequirements(checked === true)} />
        Ignore requirements
      </label>
    </div>
  ) : null;

  if (pendingSetup) return <div className="flex flex-col gap-5 p-4 sm:p-6">
    <PageHeader title={`${pendingSetup.service.name} is created`} description="Its routes and storage are saved. Finish saving its environment and starting the first deployment." />
    {create.isError && <p role="alert">{create.error instanceof Error ? create.error.message : "Setup could not complete."} Retry finishes this service without creating another service or volume.</p>}
    <div className="flex gap-3"><Button disabled={create.isPending} onClick={() => create.mutate()}>{create.isPending ? "Finishing setup…" : "Retry setup"}</Button><Button variant="outline" disabled={create.isPending} onClick={() => { editorTouched.current = false; void navigate({ to: "/ns/$ns/services/$service", params: { ns, service: pendingSetup.service.name } }); }}>Open service</Button></div>
  </div>;

  return (
    <div className="min-w-0 w-full p-4 sm:p-6">
      <Button variant="ghost" size="sm" className="mb-6 w-fit -ml-2" disabled={create.isPending} onClick={() => void navigate({ to: "/ns/$ns/services", params: { ns } })}><ArrowLeft />Services</Button>
      <div className="mb-8">
        <PageHeader title="Create a service" description={<>Deploy a new service to <span className="font-mono text-foreground">{ns}</span>.</>} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Step index={0} {...stepProps}>
            <div className="grid items-stretch gap-5 xl:grid-cols-2">
            <Section title="Name" description="Give this service a name and choose where it runs. Use 3–50 lowercase letters, digits, or dashes.">
              <div className="flex flex-col gap-2">
                <Input
                  className="font-mono"
                  value={name}
                  onChange={(e) => {
                    setNameTouched(true);
                    setName(toServiceName(e.target.value, serviceNameMax));
                  }}
                  placeholder="my-app"
                  autoFocus
                  aria-label="Service name"
                  aria-invalid={!!name && !nameValid}
                />
                {host && (
                  <HostLine host={host} href={`https://${host}`} label="public address" className="text-muted-foreground" />
                )}
              </div>
              {regionList.length > 0 && region && (
                <div className="mt-5 grid gap-2">
                  <div className="text-sm font-medium">Region</div>
                  <RegionPicker regions={regionList} value={region.id} onChange={setRegionId} />
                </div>
              )}
            </Section>

            <Section title="Runtime / Application" description="What your service runs: your own code on a runtime, or a ready-to-use application.">
              <Tabs value={kind} onValueChange={(v) => { setKind(v as Kind); setCatalogFilter(""); }} className="gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <TabsList>
                    <TabsTrigger value="runtime">Runtime</TabsTrigger>
                    <TabsTrigger value="application">Application</TabsTrigger>
                  </TabsList>
                  {choices.length > CATALOG_FILTER_MIN && (
                    <div className="relative min-w-40 flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                      <Input value={catalogFilter} onChange={(e) => setCatalogFilter(e.target.value)} placeholder={isApp ? "Filter applications" : "Filter runtimes"} aria-label={isApp ? "Filter applications" : "Filter runtimes"} className="h-8 pl-8" />
                    </div>
                  )}
                </div>
                <TabsContent value="runtime">
                  {models.isLoading ? (
                    <Skeleton className="h-24" />
                  ) : runtimes.length ? (
                    <CatalogGrid items={filterCatalog(runtimes, catalogFilter)} value={runtime} onChange={setRuntime} label="Runtime" />
                  ) : (
                    <p className="text-sm text-muted-foreground">No runtimes are available yet. Contact your administrator.</p>
                  )}
                </TabsContent>
                <TabsContent value="application">
                  {applications.length ? (
                    <CatalogGrid items={filterCatalog(applications, catalogFilter)} value={runtime} onChange={setRuntime} label="Application" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 border border-dashed px-6 py-10 text-center">
                      <Package className="size-6 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground">No ready-to-use applications are available yet.</p>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
              {selectedRuntime && (
                <RuntimeSpotlight runtime={selectedRuntime} docs={runtimeDocsPath(selectedRuntime)}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <Label htmlFor="stay-current">Stay Current</Label>
                      <p className="mt-1 text-sm text-muted-foreground">Redeploy automatically when a new version of {selectedRuntime.name} is released.</p>
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex shrink-0" tabIndex={info.data?.stay_current_required ? 0 : undefined}>
                          <Switch id="stay-current" className={info.data?.stay_current_required ? "pointer-events-none" : undefined} checked={!!info.data?.stay_current_required || stayCurrent} disabled={info.isPending || !!info.data?.stay_current_required} onCheckedChange={setStayCurrent} />
                        </span>
                      </TooltipTrigger>
                      {info.data?.stay_current_required && <TooltipContent>Required during testing phase.</TooltipContent>}
                    </Tooltip>
                  </div>
                </RuntimeSpotlight>
              )}
            </Section>
            </div>
          </Step>
          <Step index={1} title={isApp ? "Startup" : undefined} {...stepProps}>
            {!isApp && (
              <Section title="Source" description="Deploy a Git repository, or paste one file directly into the editor.">
                <Tabs value={sourceMode} onValueChange={(value) => selectSourceMode(value as SourceMode)} className="gap-4">
                  <TabsList>
                    <TabsTrigger value="repository"><GitBranch /> Repository</TabsTrigger>
                    <TabsTrigger value="editor" disabled={!hasEditorTemplate} title={hasEditorTemplate ? undefined : "This runtime has no editor template"}><FileCode2 /> Code editor</TabsTrigger>
                  </TabsList>
                  <TabsContent value="repository">
                    <div className="flex flex-col gap-4">
                      <SourceProviderCards
                        value={provider}
                        onChange={(next) => { providerTouched.current = true; setProvider(next); if (next === "git" && !ref.trim()) setRef("master"); }}
                        githubDescription={githubConnections.isPending ? "Checking the GitHub connection…" : githubConnections.data && !githubConnections.data.available ? "Not available on this platform yet." : githubReady ? "Clone from GitHub repository." : "Connect it in Settings → Integrations."}
                      />
                      {provider === "github" ? (
                        <GitHubSource ns={ns} nsId={namespace.data?.id} selection={githubSelection} onSelection={(next) => setGithubSelection(next)} ref={ref} onRefChange={setRef} workDir={workDir} onWorkDirChange={setWorkDir} />
                      ) : (
                        <RepositorySource ns={ns} nsId={namespace.data?.id} url={repoUrl} onUrlChange={setRepoUrl} secret={gitSecret} onSecretChange={setGitSecret} />
                      )}
                      {provider === "git" && <div className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                          <Label htmlFor="ref">Branch or tag</Label>
                          <Input id="ref" className="font-mono" value={ref} onChange={(e) => { refTouched.current = true; setRef(e.target.value); }} spellCheck={false} />
                        </div>
                        <div className="grid gap-1.5">
                          <Label htmlFor="workdir">Working directory</Label>
                          <Input id="workdir" className="font-mono" placeholder="/" value={workDir} onChange={(e) => setWorkDir(e.target.value)} spellCheck={false} />
                        </div>
                      </div>}
                    </div>
                  </TabsContent>
                  <TabsContent value="editor">
                    <div className="flex flex-col gap-3">
                      <div className="grid gap-1.5">
                        <Label htmlFor="source-filename">Filename</Label>
                        <Input id="source-filename" className="font-mono" value={sourceFilename} onChange={(e) => { editorTouched.current = true; setSourceFilename(e.target.value); }} spellCheck={false} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="source-code">Code</Label>
                        <LazyCodeEditor
                          id="source-code"
                          label="Code"
                          filename={sourceFilename}
                          value={sourceCode}
                          onChange={(value) => { editorTouched.current = true; setSourceCode(value); }}
                          height="36rem"
                          dirty
                          valid={ready}
                          saving={create.isPending}
                          onDeploy={() => create.mutate()}
                        />
                        <p className="text-xs text-muted-foreground">{compiled ? "The file is snapshotted on each deploy. The running service gets the binary, not this source." : "The file is snapshotted on each deploy and mounted read-only in the running service."}</p>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
                <div className="mt-4 grid gap-1.5">
                  <Label htmlFor="build" className="flex items-baseline gap-2">
                    Build script <span className="text-xs font-normal text-muted-foreground">Optional</span>
                  </Label>
                  <Textarea id="build" className="min-h-24 font-mono text-sm" placeholder={selectedRuntime?.example_build_script} value={buildScript} onChange={(e) => setBuildScript(e.target.value)} spellCheck={false} />
                  <p className="text-xs text-muted-foreground">Runs after the source is prepared, with your environment variables and build variables. A failing command fails the deploy.</p>
                </div>
                {selectedRuntime?.compiled_default && (
                <div className="mt-4 flex items-start gap-2.5">
                  <Checkbox id="compiled" className="mt-0.5" checked={compiled} onCheckedChange={(checked) => setCompiled(checked === true)} />
                  <div className="grid gap-1">
                    <Label htmlFor="compiled">Compiled binary</Label>
                    <p className="text-xs text-muted-foreground">Compile into a single binary. Can reduce startup time and slightly reduce storage cost.</p>
                  </div>
                </div>
                )}
                {selectedRuntime?.compiled_default && compiled && (
                  <div className="mt-3 grid gap-1.5">
                    <Label htmlFor="target-binary">Binary path</Label>
                    <Input id="target-binary" className="font-mono" placeholder={sourceMode === "editor" ? selectedRuntime?.target_binary_example_editor : selectedRuntime?.target_binary_example} value={targetBinary} onChange={(e) => setTargetBinary(e.target.value)} spellCheck={false} />
                    <p className="text-xs text-muted-foreground">The running service gets this file and not the rest of the source. The path is relative to the working directory.</p>
                  </div>
                )}
                <div className="mt-4"><BuildVariables rows={buildEnv} onChange={setBuildEnv} /></div>
              </Section>
            )}

            <Section title="Entrypoint" description={isApp ? "The application provides its start command." : "The command that starts your service, run from the working directory."}>
              <div className="grid gap-1.5">
                <Label htmlFor="entry">Command</Label>
                <Input id="entry" className="font-mono" placeholder={isApp ? "Set by the application" : selectedRuntime?.example_entrypoint || "./start.sh"} value={isApp ? (selectedRuntime?.entrypoint ?? "") : entrypoint} onChange={(e) => { entrypointTouched.current = true; setEntrypoint(e.target.value); }} disabled={isApp} spellCheck={false} />
              </div>
                {isPrivate && <p className="mt-3 text-xs text-muted-foreground">This application listens privately on port <span className="font-mono">{listenerPort}</span>. Choose its network in Resources.</p>}
            </Section>
          </Step>
          {hasTrafficStep && <Step index={2} {...stepProps}>
            <Section title="Traffic" description="Give requests a way in. Choose your listener, then decide where each path goes.">
              <div className="flex items-center justify-between gap-4 border-b pb-5">
                <div><Label htmlFor="public-http" className="text-sm font-medium">Public HTTP</Label><p className="mt-1 text-xs text-muted-foreground">{isWeb ? "Your service gets a public address with HTTPS." : "Run as a background worker with no public address."}</p></div>
                <Switch id="public-http" checked={isWeb} disabled={isApp || create.isPending} onCheckedChange={setPublicHTTP} />
              </div>
              {isWeb ? <div className="grid gap-5 pt-5">
                <div className="overflow-hidden border border-primary/20 bg-primary/5">
                  <div className="flex items-center gap-2 border-b border-primary/10 px-4 py-2.5"><Globe className="size-3.5 text-primary" /><span className="text-sm font-medium text-primary">Default route</span><span className="ml-auto text-xs text-muted-foreground">All unmatched paths</span></div>
                  <div className="grid items-center gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_1.5rem_10rem] sm:p-5">
                    <div className="min-w-0"><p className="mb-1.5 text-xs font-medium text-muted-foreground">Your public address</p><p className="truncate text-sm" title={host || name}>{host || name || "Your service"}<span className="text-primary"> /</span></p><p className="mt-2 text-xs leading-relaxed text-muted-foreground">The main entrance. Path rules below can branch off to other listeners.</p></div>
                    <ArrowRight className="hidden size-4 text-primary/50 sm:block" aria-hidden="true" />
                    <PrimaryPortInput value={listenerPort} onChange={setPort} disabled={!canConfigureTraffic || create.isPending} />
                  </div>
                </div>
                {canConfigureTraffic ? (
                  <AdditionalPortsEditor ports={additionalPorts} onChange={setAdditionalPorts} routeCount={routes.length} disabled={create.isPending}>
                    <CreationRoutesEditor namespaceId={namespace.data?.id} name={name} primary={portNumber} ports={additionalPorts} routes={routes} onChange={setRoutes} disabled={create.isPending} />
                  </AdditionalPortsEditor>
                ) : <p className="text-xs text-muted-foreground">Only namespace administrators can configure ports and routes.</p>}
              </div> : <div className="mt-5 flex items-start gap-3 border border-dashed bg-muted/30 p-4"><Workflow className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div><p className="text-sm font-medium">A worker, behind the scenes</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Ideal for queues, bots, and scheduled work. Turn on Public HTTP when your code needs to receive requests.</p></div></div>}
            </Section>
          </Step>}
          <Step index={resourcesStep} {...stepProps}>
            <div className="grid items-stretch gap-5 xl:grid-cols-2">
            <Section title="Volume" description="Persistent storage that keeps its data across deploys and restarts." optional>
              <Tabs value={volumeMode} onValueChange={(v) => setVolumeMode(v as VolumeMode)} className="gap-4">
                <TabsList>
                  <TabsTrigger value="none">None</TabsTrigger>
                  <TabsTrigger value="new">New volume</TabsTrigger>
                  <TabsTrigger value="existing">Existing volume</TabsTrigger>
                </TabsList>
                <TabsContent value="none">
                  <p className="text-sm text-muted-foreground">Files written by the service are lost when it restarts or deploys. You can attach a volume later.</p>
                </TabsContent>
                <TabsContent value="new">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="vol-name">Name</Label>
                      <Input
                        id="vol-name"
                        className="font-mono"
                        placeholder="my-app-data"
                        value={volumeName}
                        onChange={(e) => {
                          setVolumeNameTouched(true);
                          setVolumeName(toVolumeName(e.target.value));
                        }}
                        aria-invalid={volumeNameTaken}
                        spellCheck={false}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="vol-size">Size</Label>
                      <SizeInput id="vol-size" value={volumeSize} unit={volumeUnit} onValue={setVolumeSize} onUnit={setVolumeUnit} />
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Space is used as data is written, up to the size. Volumes can grow later, never shrink.
                    {storageLeft !== undefined && ` This namespace has ${formatStorage(storageLeft)} of volume space left.`}
                  </p>
                </TabsContent>
                <TabsContent value="existing">
                  {freeVolumes.length ? (
                    <Select value={volumeId} onValueChange={setVolumeId}>
                      <SelectTrigger aria-label="Volume" className="w-full sm:w-80">
                        <SelectValue placeholder="Choose a volume" />
                      </SelectTrigger>
                      <SelectContent>
                        {freeVolumes.map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            <span className="font-mono">{v.name}</span>
                            <span className="text-muted-foreground">{formatStorage(v.size_mb)}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No unattached volumes for {model?.name ?? "this tier"}.{" "}
                      <Link to="/ns/$ns/storage" params={{ ns }} className="text-foreground underline underline-offset-4">
                        Manage volumes
                      </Link>
                    </p>
                  )}
                </TabsContent>
              </Tabs>
              {hasVolume && (
                <div className="mt-4 grid gap-1.5">
                  <Label htmlFor="vol-path">Mount path</Label>
                  <div className="flex items-center gap-1 font-mono text-sm">
                    <span className="text-muted-foreground">/srv/</span>
                    <Input
                      id="vol-path"
                      className="font-mono"
                      value={fixedMount || mountPath}
                      onChange={(e) => setMountPath(e.target.value)}
                      placeholder="data"
                      spellCheck={false}
                      disabled={!!fixedMount}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {isApp
                      ? "Where the application keeps its data."
                      : fixedMount
                        ? "Where this runtime keeps its data."
                        : "A directory in your repository. Anything the repository has there is hidden while the volume is mounted."}
                  </p>
                </div>
              )}
            </Section>

            <Section docs="domains-and-networks/#connect-services-privately" title="Private network" description="Lets this service reach other services in the network by name." optional={!requirementText || ignoreRequirements}>
              {regionNetworks.length ? (
                <div className="flex flex-col gap-2">
                  <NetworkSelect networks={regionNetworks} region={region?.id} value={networkId} onChange={setNetworkId} />
                  {network && (
                    <p className="text-sm text-muted-foreground">
                      Reachable at <span className="font-mono text-foreground">{privateName(name || "my-app", network.name)}</span> from the network's other services.
                    </p>
                  )}
                  {requirementNotice}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">
                    {networks.data?.length && region ? `This namespace has no networks in ${region.display_name}.` : "This namespace has no networks."}{" "}
                    <Link to="/ns/$ns/networks" params={{ ns }} className="text-foreground underline underline-offset-4">
                      Create one
                    </Link>{" "}
                    to connect services privately.
                  </p>
                  {requirementNotice}
                </div>
              )}
            </Section>

            </div>
            <Section
              title="Environment variables"
              description={
                missingRequired || env.some((r) => r.required)
                  ? "This runtime needs the variables below before it can start. A suggested value is filled in where the runtime has one. A required one can't be removed, and a required secret stays a secret."
                  : "Add environment variables to your service."
              }
              optional={!env.some((r) => r.required)}
            >
              <div className="flex flex-col gap-4">
                <EnvReference href={selectedRuntime?.env_reference} />
                <EnvEditor rows={env} onChange={setEnv} namespace={namespace.data?.id} network={networkId} />
              </div>
            </Section>
          </Step>
          <Step index={computeStep} {...stepProps}>
            <Section docs="services/scaling/" title="Tier" description="The resources each cell gets. Scale out by adding cells.">
              {models.isLoading || regions.isLoading ? (
                <Skeleton className="h-40" />
              ) : !models.data?.length || !region ? (
                <p className="text-sm text-muted-foreground">No capacity is available yet. Contact your administrator.</p>
              ) : (
                <div className="flex flex-col gap-6">
                  <div className="grid gap-2">
                    <div className="font-medium">Model</div>
                    <ModelPicker
                      models={regionModels}
                      value={modelId}
                      onChange={setModelId}
                      unavailable={(m) =>
                        !runtime
                          ? undefined
                          : !offers(m)
                            ? `Not available for ${selectedRuntime?.name ?? "this runtime"}`
                            : !suits(m)
                              ? `No tier with the ${runtimeMinimum(selectedRuntime)} ${selectedRuntime?.name ?? "this runtime"} needs`
                              : undefined
                      }
                    />
                  </div>
                  <Separator />
                  <TierSlider
                    tiers={model?.tiers ?? []}
                    value={tier}
                    onChange={setTier}
                    minCpu={selectedRuntime?.min_cpu}
                    minMemoryMB={selectedRuntime?.min_memory_mb}
                  />
                  <Separator />
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="font-medium">Cells</div>
                      <div className="text-sm text-muted-foreground">
                        {hasVolume ? "A service with a volume runs one cell." : `Identical copies of your service${isWeb ? ", with traffic balanced across them" : ""}.`}
                      </div>
                    </div>
                    {(!hasVolume || allowOndemand) && <CellStepper value={ondemand ? "ondemand" : cells} onChange={setScale} max={hasVolume ? 1 : 20} allowOndemand={allowOndemand} plusHint={hasVolume ? "A volume limits this service to one running cell." : undefined} />}
                  </div>
                  {allowOndemand && (
                    <p className="text-sm text-muted-foreground">
                      {ondemand
                        ? "On-demand: this service sleeps when idle and wakes on the next request. You pay only while it is awake."
                        : <>Idle most of the time? <button type="button" className="font-medium text-primary hover:underline" onClick={() => setScale("ondemand")}>Try On-demand</button>. It sleeps when idle and wakes on traffic.</>}
                    </p>
                  )}
                  {(cpuLeft !== undefined || memoryLeft !== undefined) && (
                    <p className="text-sm text-muted-foreground">
                      This namespace has{" "}
                      {[cpuLeft !== undefined && formatCpu(cpuLeft), memoryLeft !== undefined && `${formatMemory(memoryLeft)} of memory`].filter(Boolean).join(" and ")} left for
                      running services.
                    </p>
                  )}
                </div>
              )}
            </Section>
          </Step>
        </div>

        {/* The cost and launch column keeps its space on every step, and fills in on the last. */}
        {step === lastStep ? (
          <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:self-start">
            <div className="border border-primary/30 bg-primary/5 p-5" aria-live="polite" aria-atomic="true">
              <p className="text-sm font-medium">Estimated compute cost</p>
              <div className="mt-4 flex flex-wrap items-baseline gap-2"><span className="break-all tracking-tight">{computePerMonth === undefined ? "—" : <Money amount={computePerMonth} className="text-4xl" />}</span><span className="text-sm text-muted-foreground">/ month</span></div>
              <p className="mt-2 text-sm text-muted-foreground">{computePerHour === undefined ? "Select a tier to see pricing" : <><Money amount={computePerHour} /> / hour</>}</p>
              <dl className="mt-5 grid gap-2 border-t border-primary/15 pt-4 text-xs">
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Per cell / month</dt><dd>{selectedTier ? <Money amount={selectedTier.credits_per_hour * 720 * (ondemand ? 0.25 : 1)} /> : "—"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Running cells</dt><dd className="font-mono">{ondemand ? "On-demand" : cells}</dd></div>
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{ondemand ? "Assumes the cell runs 25% of 720 hours (30 days). Sleeping compute costs $0 after the one-minute minimum. " : "Based on 720 hours (30 days) of continuous running. "}Compute charges stop when cells stop. Repository and volume storage are billed separately by data stored, including while stopped.</p>
              {hasVolume && <p className="mt-3 border-t border-primary/15 pt-3 text-xs leading-relaxed text-muted-foreground">{volumeMode === "new" ? "Your new volume’s capacity is not a fixed storage charge. Billing grows with the data written." : "Attaching an existing volume does not duplicate its storage charge."}</p>}
            </div>
            <Card className="gap-4">
              <CardHeader>
                <p className="mb-1 text-xs text-muted-foreground">Ready to launch</p>
                <CardTitle className="break-all font-mono">{name || "my-app"}</CardTitle>
                <CardDescription>{isWeb ? "Web service" : isPrivate ? "Private service" : "Worker"}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 text-sm">
                <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
                  {!isApp && (
                    <>
                      <Row label="Source">{sourceMode === "editor" ? <span className="font-mono">{sourceFilename || "—"}</span> : repo ? <span className="font-mono">{repo.path}</span> : "—"}</Row>
                      {sourceMode === "repository" && <Row label="Branch"><span className="font-mono">{ref || "master"}</span></Row>}
                      {compiled && <Row label="Compiled"><span className="font-mono">{targetBinary.trim() || "—"}</span></Row>}
                    </>
                  )}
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
                  <Row label={kind === "application" ? "Application" : "Runtime"}>
                    {selectedRuntime ? (
                      <span className="inline-flex items-center gap-1.5">
                        <RuntimeIcon runtime={selectedRuntime} className="size-4" />
                        {selectedRuntime.name}
                      </span>
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="Region">{region ? <RegionLabel region={region} /> : "—"}</Row>
                  <Row label="Model">{model?.name ?? "—"}</Row>
                  <Row label="Tier">
                    <span className="font-mono">
                      {ondemand ? "On-demand" : cells} × {selectedTier?.name ?? "—"}
                    </span>
                  </Row>
                  {hasVolume && (
                    <Row label="Volume">
                      <span className="font-mono text-xs leading-5">
                        {volumeMode === "new"
                          ? `${volumeName || "—"} · ${volumeSizeMB ? formatStorage(volumeSizeMB) : "—"}`
                          : existingVolume
                            ? `${existingVolume.name} · ${formatStorage(existingVolume.size_mb)}`
                            : "—"}
                      </span>
                    </Row>
                  )}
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
                  Create & deploy
                </Button>
                <p className="text-xs text-muted-foreground">{missing || "Your service goes live as each cell becomes healthy."}</p>
              </CardContent>
            </Card>
          </aside>
        ) : <div className="hidden lg:block" aria-hidden="true" />}
      </div>
    </div>
  );
}


/** One step of the page: its title, then its sections while open, or a summary once filled in. */
function Step({ index, title, titles, open, reached, problems, summaries, onOpen, children }: { index: number; title?: string; titles: string[]; open: number; reached: number; problems: string[]; summaries: string[]; onOpen: (index: number) => void; children: React.ReactNode }) {
  const isOpen = open === index;
  const done = index < reached && !problems[index];
  // A step can be opened when it has been reached and every step before it is filled in.
  const openable = !isOpen && index <= reached && problems.slice(0, index).every((p) => !p);
  const last = index === titles.length - 1;
  return (
    <section id={`step-${index}`} className="flex min-w-0 scroll-mt-20 flex-col gap-5">
      <button
        type="button"
        disabled={!openable}
        aria-expanded={isOpen}
        onClick={() => onOpen(index)}
        className={cn("flex w-full min-w-0 items-center gap-3 border bg-card px-4 py-3 text-left transition-colors", isOpen && "border-primary/40", openable && "hover:bg-muted/40", !openable && !isOpen && "opacity-60")}
      >
        <span className={cn("flex size-6 shrink-0 items-center justify-center border", done ? "border-primary bg-primary text-primary-foreground" : isOpen ? "border-primary text-primary" : "text-muted-foreground")} aria-hidden="true">
          {done ? <Check className="size-3.5" /> : <span className={cn("size-1.5", isOpen ? "bg-primary" : "bg-muted-foreground/50")} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium tracking-tight">{title ?? titles[index]}</span>
          {!isOpen && summaries[index] && index < reached && <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">{summaries[index]}</span>}
        </span>
        {openable && <span className="shrink-0 text-xs text-muted-foreground">Edit</span>}
      </button>
      {isOpen && (
        <>
          {children}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {!last && problems[index] && <span className="mr-auto text-sm text-muted-foreground">{problems[index]}</span>}
            {index > 0 && <Button type="button" variant="outline" onClick={() => onOpen(index - 1)}><ArrowLeft /> Back</Button>}
            {!last && <Button type="button" disabled={!!problems[index]} onClick={() => onOpen(index + 1)}>Next <ArrowRight /></Button>}
          </div>
        </>
      )}
    </section>
  );
}

// Long catalogs get a filter field; short ones fit at a glance.
const CATALOG_FILTER_MIN = 12;

function filterCatalog<T extends { name: string; description: string }>(items: T[], query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q));
}

function CatalogGrid({ items, value, onChange, label }: { items: Parameters<typeof RuntimePicker>[0]["runtimes"]; value: string; onChange: (id: string) => void; label: string }) {
  if (!items.length) return <p className="border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Nothing matches that filter.</p>;
  return <RuntimePicker runtimes={items} value={value} onChange={onChange} label={label} />;
}

function Section({ title, description, optional, docs, children }: { title: string; description: string; optional?: boolean; docs?: string; children: React.ReactNode }) {
  const Icon = title === "Name" ? Settings2 : title === "Runtime / Application" ? Package : title === "Source" ? GitBranch : title === "Entrypoint" ? Workflow : title === "Traffic" ? Globe : title === "Tier" ? Box : title === "Volume" ? HardDrive : title === "Private network" ? NetworkIcon : KeyRound;
  const heading = title === "Runtime / Application" ? "Runtime or application" : title === "Tier" ? "Compute & scale" : title === "Entrypoint" ? "Start command" : title === "Volume" ? "Persistent storage" : title === "Name" ? "Service identity" : title;
  return (
    <Card className="h-full min-w-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <Icon className="size-4 text-primary" />{heading}
          {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
          {docs && <DocsLink path={docs} topic={heading} />}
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
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
