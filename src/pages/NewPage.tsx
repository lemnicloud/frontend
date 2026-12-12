import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useBlocker, useNavigate, useParams } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AppWindow, ArrowLeft, ArrowRight, Check, Clock3, FileText, FolderOpen, Globe, HardDrive, Loader2, Lock, Route, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { pb, type Page, type Region, type Volume } from "@/lib/pb";
import { toServiceName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNamespace, useNamespaceUsage } from "@/pages/Overview";
import { useVolumes } from "@/pages/Volumes";
import { eligibleVolumes, usePages, usePagesRealtime, usePagesWriter } from "@/pages/Pages";
import { PageHeader, SectionLabel } from "@/components/console";
import { SelectionCard } from "@/components/selection-card";
import { formatStored } from "@/components/volume-meter";
import { RegionName, RegionPicker, useRegions } from "@/components/service-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";

// Names the backend refuses for every page, plus "new", which is this screen's address.
const reservedNames = ["www", "api", "admin", "app", "status", "console", "new"];
const nameMin = 3;
const nameMax = 50;

export function NewPagePage() {
  const { ns } = useParams({ strict: false }) as { ns: string };
  const namespace = useNamespace(ns);
  const nsId = namespace.data?.id;
  const pages = usePages(nsId);
  usePagesRealtime(nsId);
  const writer = usePagesWriter(nsId);
  const usage = useNamespaceUsage(nsId);
  const regions = useRegions();
  const volumes = useVolumes(nsId);
  const back = <Button className="w-fit" variant="outline" asChild><Link to="/ns/$ns/pages" params={{ ns }}>Back to pages</Link></Button>;

  if (namespace.isError || pages.isError || regions.isError || volumes.isError) {
    return <div className="grid gap-4 p-6"><p role="alert">Page creation couldn’t be loaded.</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void namespace.refetch(); void pages.refetch(); void regions.refetch(); void volumes.refetch(); }}>Retry</Button>{back}</div></div>;
  }
  if (!nsId || !namespace.data || pages.isPending || regions.isPending || volumes.isPending || usage.isPending) {
    return <div className="grid gap-6 p-6"><Skeleton className="h-20" /><Skeleton className="h-96" /></div>;
  }
  const pageRegions = (regions.data ?? []).filter((r) => !!r.pages_domain);
  const limit = usage.data?.limits.pages;
  const used = usage.data?.used.pages ?? pages.data?.length ?? 0;
  const blocked = !writer
    ? "Only owners, admins, and developers can create pages."
    : limit !== undefined && used >= limit
      ? `This namespace has reached its limit of ${limit} ${limit === 1 ? "page" : "pages"}. Delete a page or ask the platform operator to raise the limit.`
      : !pageRegions.length
        ? "No region offers Pages yet."
        : "";
  if (blocked) return <div className="grid gap-4 p-6"><p role="alert">{blocked}</p>{back}</div>;
  return <PageForm ns={ns} nsId={nsId} slug={namespace.data.slug} regions={pageRegions} volumes={volumes.data ?? []} pages={pages.data ?? []} />;
}

const stepTitles = ["Address", "Files", "Routing", "Review"];
type Field = "name" | "region" | "volume" | "root" | "spa";
const fieldStep: Record<Field, number> = { name: 0, region: 0, volume: 1, root: 1, spa: 2 };

function PageForm({ ns, nsId, slug, regions, volumes, pages }: { ns: string; nsId: string; slug: string; regions: Region[]; volumes: Volume[]; pages: Page[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [regionId, setRegionId] = useState(regions[0]?.id ?? "");
  const [source, setSource] = useState<"volume" | "later">("volume");
  const [volumeId, setVolumeId] = useState("");
  const [spa, setSpa] = useState(false);
  const [rootInput, setRootInput] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const didSave = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const region = regions.find((r) => r.id === regionId) ?? regions[0];
  const eligible = eligibleVolumes(volumes, region?.id);
  const volume = source === "volume" ? eligible.find((v) => v.id === volumeId) : undefined;
  const host = `${name || "my-site"}.${slug}.${region?.pages_domain ?? ""}`;
  // The folder in the volume to serve, as the backend stores it: no slashes at either end.
  const root = rootInput.split("/").filter(Boolean).join("/");
  const rootProblem = root.split("/").some((segment) => segment === "." || segment === ".." || segment.includes("\\")) ? "Use a folder path such as /static, without . or .. segments." : root.length > 200 ? "Use a folder path of at most 200 characters." : "";

  // A chosen volume that stops qualifying (made private, S3 turned off) is dropped.
  useEffect(() => {
    if (volumeId && !eligible.some((v) => v.id === volumeId)) setVolumeId("");
  }, [volumeId, eligible]);

  const nameProblem = !name ? "Enter a name." : name.length < nameMin ? `Use at least ${nameMin} characters.` : reservedNames.includes(name) ? "This name is reserved." : pages.some((p) => p.name === name) ? "A page with this name already exists." : "";
  const problems = [
    errors.name || errors.region || nameProblem || (!region ? "Choose a region." : ""),
    errors.volume || errors.root || rootProblem || (source === "volume" && !volume ? (eligible.length ? "Choose a volume, or connect one later." : "No volume is ready to serve. Connect one later, or make one public in Storage.") : ""),
    errors.spa || "",
    "",
  ];
  const valid = problems.every((p) => !p);
  const summaries = [
    host,
    volume ? `${volume.name}${root ? ` /${root}` : ""}` : "Connect later",
    spa ? "Single-page app" : "Static site",
    "",
  ];
  const dirty = !!name || !!volumeId || spa || !!rootInput || source !== "volume";

  const goTo = (next: number) => {
    setStep(next);
    setReached((previous) => Math.max(previous, next));
    requestAnimationFrame(() => document.getElementById(`page-step-${next}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const clearError = (...fields: Field[]) => setErrors((prev) => {
    const next = { ...prev };
    for (const field of fields) delete next[field];
    return next;
  });

  const create = useMutation({
    mutationFn: () => pb.collection("pages").create<Page>({ namespace: nsId, name, region: region?.id, spa, root, ...(volume ? { volume: volume.id } : {}) }),
    onSuccess: async (page) => {
      didSave.current = true;
      await Promise.all([qc.invalidateQueries({ queryKey: ["pages"] }), qc.invalidateQueries({ queryKey: ["usage"] }), qc.invalidateQueries({ queryKey: ["page-for-volume"] })]);
      toast.success(`Created ${page.name}`);
      if (mounted.current) void navigate({ to: "/ns/$ns/pages/$page", params: { ns, page: page.name } });
    },
    onError: (e: any) => {
      const data = e?.response?.data ?? {};
      const next: Partial<Record<Field, string>> = {};
      for (const field of Object.keys(fieldStep) as Field[]) if (data[field]?.message) next[field] = data[field].message;
      setErrors(next);
      const first = (Object.keys(next) as Field[]).map((f) => fieldStep[f]).sort()[0];
      if (first !== undefined) goTo(first);
    },
  });
  const generalError = create.isError && !Object.keys(errors).length ? (() => { const e: any = create.error; const data = e?.response?.data ?? {}; return data.namespace?.message ?? e?.response?.message ?? e?.message; })() : "";

  useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (didSave.current || current.pathname === next.pathname) return false;
      if (!dirty && !create.isPending) return false;
      return !window.confirm(create.isPending ? "The page is still being created. Leave this page?" : "Discard this new page?");
    },
    enableBeforeUnload: (dirty || create.isPending) && !didSave.current,
  });

  const stepProps = { open: step, reached, problems, summaries, onOpen: goTo };
  return (
    <div className="flex min-w-0 w-full flex-col gap-6 p-4 sm:p-6">
      <Button variant="ghost" size="sm" className="w-fit -ml-2" disabled={create.isPending} onClick={() => void navigate({ to: "/ns/$ns/pages", params: { ns } })}><ArrowLeft />Pages</Button>
      <PageHeader title="Create a page" description={<>Publish a static site from <span className="font-mono text-foreground">{slug}</span>.</>} />
      <form onSubmit={(event) => { event.preventDefault(); if (step < stepTitles.length - 1) { if (!problems[step]) goTo(step + 1); } else if (valid && !create.isPending) create.mutate(); }}>
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <fieldset disabled={create.isPending} className="grid min-w-0 gap-5 disabled:opacity-70">
            <Step index={0} {...stepProps}>
              <Section icon={Globe} title="Site address" description={`Its name and region are permanent. Use ${nameMin}–${nameMax} lowercase letters, digits, or dashes.`}>
                <div className="grid gap-2">
                  <Label htmlFor="page-name">Name</Label>
                  <Input id="page-name" className="font-mono" autoFocus maxLength={nameMax} value={name} onChange={(e) => { setName(toServiceName(e.target.value, nameMax)); clearError("name"); }} placeholder="my-site" aria-invalid={!!errors.name || (!!name && !!nameProblem)} />
                  {(errors.name || (name && nameProblem)) && <p role="alert" className="text-xs text-destructive">{errors.name || nameProblem}</p>}
                </div>
                <div className="mt-4 flex min-w-0 items-center gap-2 border bg-muted/30 px-3 py-2.5 font-mono text-sm" aria-label="Site address preview">
                  <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 break-all"><span className="text-muted-foreground">https://</span><span className={cn(name ? "text-primary" : "text-muted-foreground")}>{name || "my-site"}</span><span className="text-muted-foreground">.{slug}.{region?.pages_domain}</span></span>
                </div>
                <div className="mt-5 grid gap-2">
                  <div className="text-sm font-medium">Region</div>
                  {region && <RegionPicker regions={regions} value={region.id} onChange={(id) => { if (id !== region.id) { setRegionId(id); setVolumeId(""); clearError("region", "volume"); } }} />}
                  {errors.region && <p role="alert" className="text-xs text-destructive">{errors.region}</p>}
                  <p className="text-xs text-muted-foreground">The site is served from this region, from a volume in the same region.</p>
                </div>
              </Section>
            </Step>

            <Step index={1} {...stepProps}>
              <Section icon={FolderOpen} title="Site files" description="A page serves the files of one public volume. Upload a build to it, and the site updates immediately.">
                <VolumeChoice ns={ns} volumes={volumes} pages={pages} eligible={eligible} region={region} value={source === "later" ? "later" : volumeId} onChange={(id) => { if (id === "later") setSource("later"); else { setSource("volume"); setVolumeId(id); } clearError("volume"); }}>
                  <div className="grid gap-2">
                    <Label htmlFor="page-root">Root folder <span className="font-normal text-muted-foreground">Optional</span></Label>
                    <Input id="page-root" className="bg-background font-mono" placeholder="/" value={rootInput} onChange={(e) => { setRootInput(e.target.value); clearError("root"); }} spellCheck={false} aria-invalid={!!(errors.root || rootProblem)} />
                    {(errors.root || rootProblem) ? <p role="alert" className="text-xs text-destructive">{errors.root || rootProblem}</p> : <p className="text-xs text-muted-foreground">Serve one folder of the volume, such as /static. Leave empty to serve the whole volume.</p>}
                  </div>
                </VolumeChoice>
                {errors.volume && <p role="alert" className="mt-3 text-xs text-destructive">{errors.volume}</p>}
              </Section>
            </Step>

            <Step index={2} {...stepProps}>
              <Section icon={Route} title="Routing" description="How a path finds its file. This can be changed later.">
                <div role="radiogroup" aria-label="Routing" className="grid gap-3 sm:grid-cols-2">
                  <Choice group="routing" value="static" selected={!spa} onChange={() => { setSpa(false); clearError("spa"); }} icon={FileText} title="Static site" description="Each path is a file. Paths with no file show 404.html." />
                  <Choice group="routing" value="spa" selected={spa} onChange={() => { setSpa(true); clearError("spa"); }} icon={AppWindow} title="Single-page app" description="Paths with no file serve index.html, so client-side routing works." />
                </div>
                {errors.spa && <p role="alert" className="mt-3 text-xs text-destructive">{errors.spa}</p>}
                <Resolution spa={spa} />
              </Section>
            </Step>

            <Step index={3} {...stepProps}>
              <Section icon={Check} title="After creating" description="What it takes to put the site online.">
                <ul className="grid gap-0">
                  {nextSteps(volume, ns).map((item, index, all) => (
                    <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
                      <span className="relative flex w-5 shrink-0 justify-center" aria-hidden>
                        {index < all.length - 1 && <span className="absolute top-3 bottom-[-1rem] w-px bg-border" />}
                        <span className={cn("relative mt-1.5 size-2", index === 0 ? "bg-primary" : "border border-primary/40 bg-card")} />
                      </span>
                      <div className="min-w-0 text-sm leading-relaxed">{item}</div>
                    </li>
                  ))}
                </ul>
              </Section>
            </Step>
          </fieldset>

          <aside className="grid min-w-0 gap-4 lg:sticky lg:top-20 lg:self-start" aria-label="Page preview">
            <BrowserPreview host={host} named={!!name} volume={volume} spa={spa} />
            <div className="border bg-card p-5">
              <SectionLabel>Summary</SectionLabel>
              <dl className="mt-4 grid gap-3 text-xs">
                <Row label="Name"><span className="font-mono">{name || "—"}</span></Row>
                <Row label="Region">{region ? <RegionName name={region.name} /> : "—"}</Row>
                <Row label="Volume">{volume ? <span className="font-mono">{volume.name}</span> : <span className="text-muted-foreground">Connect later</span>}</Row>
                <Row label="Root folder"><span className="font-mono">/{root}</span></Row>
                <Row label="Routing">{spa ? "Single-page app" : "Static site"}</Row>
                <Row label="Status">Enabled</Row>
              </dl>
            </div>
            {step === stepTitles.length - 1 && <div className="grid gap-3">
              {generalError && <p role="alert" className="border border-destructive/30 p-3 text-sm text-destructive">{generalError}</p>}
              {!valid && <p className="text-xs text-muted-foreground">{problems.find((p) => p)}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={!valid || create.isPending}>{create.isPending ? <Loader2 className="animate-spin" /> : <Globe />}Create page{!create.isPending && <ArrowRight className="ml-auto" />}</Button>
              <Button type="button" variant="outline" disabled={create.isPending} onClick={() => void navigate({ to: "/ns/$ns/pages", params: { ns } })}>Cancel</Button>
            </div>}
          </aside>
        </div>
      </form>
    </div>
  );
}

/** Picks the volume like the service form picks a runtime: a grid of compact cards, then the
    chosen one in full with the settings that follow it. Every choice comes first, the public
    volumes and then "Connect later", and the volumes that can't serve follow, greyed out.
    Volumes without public S3 are listed greyed out, with the reason on hover. */
function VolumeChoice({ ns, volumes, pages, eligible, region, value, onChange, children }: { ns: string; volumes: Volume[]; pages: Page[]; eligible: Volume[]; region?: Region; value: string; onChange: (id: string) => void; children?: ReactNode }) {
  const servedBy = (v: Volume) => pages.filter((p) => p.volume === v.id).map((p) => p.name);
  const others = volumes.filter((v) => v.region === region?.id && v.desired_state !== "deleted" && !eligible.includes(v));
  const chosen = eligible.find((v) => v.id === value);
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-1.5" role="radiogroup" aria-label="Volume">
        {eligible.map((v) => (
          <SelectionCard key={v.id} layout="inline" selected={value === v.id} onClick={() => onChange(v.id)} icon={<HardDrive className={cn("size-7 shrink-0", value === v.id ? "text-primary" : "text-muted-foreground")} />} label={<span className="block truncate font-mono">{v.name}</span>} />
        ))}
        <SelectionCard layout="inline" selected={value === "later"} onClick={() => onChange("later")} icon={<Clock3 className={cn("size-7 shrink-0", value === "later" ? "text-primary" : "text-muted-foreground")} />} label="Connect later" />
        {others.map((v) => (
          // Like the forced Stay Current switch: shown, greyed out, and the hover says why.
          <Tooltip key={v.id}>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="block min-w-0 cursor-not-allowed focus-visible:outline-2 focus-visible:outline-ring">
                <span className="pointer-events-none block">
                  <SelectionCard layout="inline" selected={false} disabled onClick={() => {}} icon={<HardDrive className="size-7 shrink-0 text-muted-foreground" />} label={<span className="block truncate font-mono">{v.name}</span>} />
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{!v.s3 ? "S3 is off" : "S3 is private"}</TooltipContent>
          </Tooltip>
        ))}
      </div>
      {(chosen || value === "later") && (
        <div className="border border-primary/40 bg-primary/5 p-4" aria-live="polite">
          <div className="flex items-start gap-4">
            {chosen ? <HardDrive className="size-11 shrink-0 text-primary" aria-hidden /> : <Clock3 className="size-11 shrink-0 text-primary" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-sm font-semibold", chosen && "font-mono")}>{chosen ? chosen.name : "Connect later"}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {chosen
                  ? `${formatStored(chosen.live_used_bytes ?? chosen.used_bytes ?? 0)} stored · Public S3${servedBy(chosen).length ? ` · Shared with ${servedBy(chosen).join(", ")}` : ""}`
                  : "Reserve the address now and connect a volume when the files are ready."}
              </p>
            </div>
          </div>
          {children && <div className="mt-4 border-t border-dashed border-primary/30 pt-4">{children}</div>}
        </div>
      )}
      {!eligible.length && <p className="text-xs text-muted-foreground">No public volume in this region yet. Turn on public S3 for one in <Link to="/ns/$ns/storage" params={{ ns }} className="text-foreground underline underline-offset-4">Storage</Link>, or connect one later.</p>}
    </div>
  );
}

/** How `/about` resolves, so the routing choice is concrete. */
function Resolution({ spa }: { spa: boolean }) {
  const lookups: [string, string][] = [
    ["about", "The exact file"],
    ["about.html", "Clean URLs"],
    ["about/index.html", "Redirects to /about/"],
    ...(spa ? [["index.html", "The app handles the route"] as [string, string]] : []),
    ["404.html", spa ? "Only for missing files, like /logo.png" : "Answered with status 404"],
  ];
  return (
    <div className="mt-5 border bg-muted/20 p-4">
      <p className="text-xs text-muted-foreground">A request for <span className="font-mono text-foreground">/about</span> tries, in order:</p>
      <ol className="mt-3 grid gap-0">
        {lookups.map(([file, note], index) => (
          <li key={file} className="relative flex gap-3 pb-3 last:pb-0">
            <span className="relative flex w-5 shrink-0 justify-center" aria-hidden>
              {index < lookups.length - 1 && <span className="absolute top-3 bottom-[-0.75rem] w-px bg-border" />}
              <span className={cn("relative mt-1.5 size-2", spa && file === "index.html" ? "bg-primary" : "border border-primary/40 bg-card")} />
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-mono text-xs">{file}</span>
              <span className="text-xs text-muted-foreground">{note}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A small browser window with the page's address, standing in for the site. */
function BrowserPreview({ host, named, volume, spa }: { host: string; named: boolean; volume?: Volume; spa: boolean }) {
  return (
    <div className="border bg-card" aria-live="polite">
      <div className="flex items-center gap-2 border-b bg-muted/30 px-3 py-2">
        <span className="flex gap-1" aria-hidden><span className="size-2 bg-muted-foreground/30" /><span className="size-2 bg-muted-foreground/30" /><span className="size-2 bg-muted-foreground/30" /></span>
        <span className="flex min-w-0 flex-1 items-center gap-1.5 border bg-background px-2 py-1 font-mono text-[11px]">
          <Lock className="size-3 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn("min-w-0 truncate", !named && "text-muted-foreground")}>{host}</span>
        </span>
      </div>
      <div className="flex min-h-36 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
        {volume ? <>
          <Globe className="size-6 text-primary" aria-hidden />
          <p className="text-sm font-medium">Serves {volume.name}</p>
          <p className="text-xs text-muted-foreground">{spa ? "Every route without a file opens index.html." : "Online once index.html is uploaded."}</p>
        </> : <>
          <HardDrive className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">No volume yet</p>
          <p className="text-xs text-muted-foreground">The address answers once a public volume is connected.</p>
        </>}
      </div>
    </div>
  );
}

function nextSteps(volume: Volume | undefined, ns: string): ReactNode[] {
  return [
    volume
      ? <>The page starts serving <span className="font-mono">{volume.name}</span> right away.</>
      : <>Connect a public volume on the page. Until then the address shows an unavailable notice.</>,
    <>Upload a build with <span className="font-mono">aws s3 sync</span> and an S3 key from <Link to="/ns/$ns/secrets" params={{ ns }} search={{ kind: "s3" }} className="underline underline-offset-4">Secrets</Link>. The page shows the exact command.</>,
    <>New files are live immediately. HTML is always revalidated, and other files are cached for a minute.</>,
  ];
}

function Step({ index, open, reached, problems, summaries, onOpen, children }: { index: number; open: number; reached: number; problems: string[]; summaries: string[]; onOpen: (index: number) => void; children: ReactNode }) {
  const isOpen = open === index;
  const done = index < reached && !problems[index];
  const openable = !isOpen && index <= reached && problems.slice(0, index).every((problem) => !problem);
  const last = index === stepTitles.length - 1;
  return <section id={`page-step-${index}`} className="flex min-w-0 scroll-mt-20 flex-col gap-5">
    <button type="button" disabled={!openable} aria-expanded={isOpen} aria-controls={`page-step-${index}-content`} onClick={() => onOpen(index)} className={cn("flex w-full min-w-0 items-center gap-3 border bg-card px-4 py-3 text-left transition-colors", isOpen && "border-primary/40", openable && "hover:bg-muted/40", !openable && !isOpen && "opacity-60")}>
      <span className={cn("flex size-6 shrink-0 items-center justify-center border", done ? "border-primary bg-primary text-primary-foreground" : isOpen ? "border-primary text-primary" : "text-muted-foreground")} aria-hidden>{done ? <Check className="size-3.5" /> : <span className={cn("size-1.5", isOpen ? "bg-primary" : "bg-muted-foreground/50")} />}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium tracking-tight">{stepTitles[index]}</span>{!isOpen && summaries[index] && index < reached && <span className="mt-0.5 block truncate font-mono text-xs text-muted-foreground">{summaries[index]}</span>}</span>
      {openable && <span className="shrink-0 text-xs text-muted-foreground">Edit</span>}
    </button>
    {isOpen && <div id={`page-step-${index}-content`} className="flex min-w-0 flex-col gap-5">
      {children}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {!last && problems[index] && <span className="mr-auto text-sm text-muted-foreground">{problems[index]}</span>}
        {index > 0 && <Button type="button" variant="outline" onClick={() => onOpen(index - 1)}><ArrowLeft />Back</Button>}
        {!last && <Button type="button" disabled={!!problems[index]} onClick={() => onOpen(index + 1)}>Next<ArrowRight /></Button>}
      </div>
    </div>}
  </section>;
}

function Section({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children: ReactNode }) {
  return <Card className="min-w-0"><CardHeader><CardTitle className="flex items-center gap-2"><Icon className="size-4 text-primary" />{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent>{children}</CardContent></Card>;
}

function Choice({ group, value, selected, onChange, icon: Icon, title, description }: { group: string; value: string; selected: boolean; onChange: () => void; icon: LucideIcon; title: string; description: string }) {
  return <SelectionCard name={group} value={value} selected={selected} onClick={onChange} icon={<Icon className={cn("size-9", selected ? "text-primary" : "text-muted-foreground")} />} label={title} description={description} />;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-all text-right">{children}</dd></div>;
}
