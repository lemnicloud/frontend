import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Activity, ArrowRight, Cloud, Copy, FileKey, GitBranch, Globe, Hammer, HardDrive, KeyRound, Lock, Network, Package, Rocket, Route, ScrollText, Search, Workflow } from "lucide-react";
import { Logo } from "@/components/logo";
import { PeekingHouse, PixelMascot, PixelPuff, poseHeight, type Pose } from "@/components/pixel-scene";
import { formatCredits, formatCreditsTrimmed } from "@/lib/format";
import { cn } from "@/lib/utils";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

// The landing page around landing.html's header, hero and sizes: LandingLead renders between
// the hero and the sizes, LandingRest after them.

const steps: { icon: LucideIcon; title: string; body: string; pose: Pose }[] = [
  { icon: GitBranch, pose: "branch", title: "Check out", body: "angelcloud fetches your repository and checks out the branch or tag you choose." },
  { icon: Hammer, pose: "hardhat", title: "Build", body: "Your build script runs if you have one. If it fails, the release that's running keeps serving." },
  { icon: Rocket, pose: "rain", title: "Roll out", body: "New copies start on the new release, and each old one stops once its replacement is healthy." },
];

const features: { icon: LucideIcon; title: string; body: string; pose: Pose }[] = [
  { icon: KeyRound, pose: "lock", title: "Environment variables", body: "Set configuration and secrets in one place. Secret values can't be read back, and saving rolls out a new release." },
  { icon: Copy, pose: "scale", title: "Scale out or up", body: "Run more copies of a service, or move it to a bigger size. Traffic is balanced across the copies." },
  { icon: HardDrive, pose: "drive", title: "Volumes", body: "Attach a disk at a path like /srv/data, or turn on S3 to reach your files from anywhere. Your data is encrypted, and outlives deploys, restarts and the service itself." },
  { icon: Network, pose: "network", title: "Private networks", body: "Connect services by names like api.backend.internal, and keep databases off the public internet." },
  { icon: Workflow, pose: "sleep", title: "Workers", body: "Leave the port empty and a service runs in the background, with no public URL." },
  { icon: Package, pose: "database", title: "Ready-made apps", body: "Start a database like PostgreSQL without a repository, kept private to its network." },
];

// Sections below the hero rise as they scroll into view (see theme.css). Only script marks
// them, and only when they start off screen, so nothing is hidden without it.
const observer =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.setAttribute("data-shown", "");
            observer?.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -8% 0px" },
      );

export function reveal(el: Element | null, delay = 0) {
  if (!el || !observer || el.hasAttribute("data-reveal")) return;
  if (el.getBoundingClientRect().top < window.innerHeight) return;
  el.setAttribute("data-reveal", "");
  if (delay) (el as HTMLElement).style.transitionDelay = `${delay}ms`;
  observer.observe(el);
}

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div ref={(el) => reveal(el)} className="max-w-2xl">
      <p className="flex items-center gap-2 text-sm font-medium text-primary"><PixelPuff className="h-1.5 w-auto shrink-0 opacity-70" />{eyebrow}</p>
      <h2 className="mt-2 text-3xl">{title}</h2>
      {children && <p className="mt-3 text-muted-foreground">{children}</p>}
    </div>
  );
}

function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="inline-flex size-9 items-center justify-center bg-primary/10 text-primary" aria-hidden>
      <Icon className="size-4.5" />
    </span>
  );
}

const GB = 1024;
// Slider stops, in MB of data stored.
const storedStops = [128, 256, 512, GB, 2 * GB, 5 * GB, 10 * GB, 25 * GB, 50 * GB, 100 * GB];
const storedTicks = [0, 3, 6, 9];

function formatSize(mb: number) {
  if (mb < GB) return `${mb} MB`;
  return mb < 1024 * GB ? `${mb / GB} GB` : `${mb / (1024 * GB)} TB`;
}

// The way zfs list prints sizes: 512M, 10G, 1T.
function zfsSize(mb: number) {
  return formatSize(mb).replace(/ (.)B$/, "$1");
}

const storageKinds = {
  disk: { label: "Disk", icon: HardDrive, sample: "pgdata", caption: "Persistent volume" },
  s3: { label: "S3", icon: Cloud, sample: "uploads", caption: "Persistent volume + S3" },
} as const;
type StorageKind = keyof typeof storageKinds;

function perGBMonth(perMBHour: number) {
  return perMBHour > 0 ? `$${formatCreditsTrimmed(GB * perMBHour * 24 * 30)}/GB/month` : "Free";
}

/**
 * The mascot grows with the data stored: twice its size at 512 MB, three times at 10 GB, and at
 * 100 GB a storm cloud, raining. Sizes are whole multiples of a pixel, so it stays crisp.
 */
function VolumeMascot({ stop }: { stop: number }) {
  const scale = stop < 3 ? 1 : stop < 7 ? 2 : 3;
  const pose: Pose = stop === storedStops.length - 1 ? "rain" : "plain";
  return (
    <div className="flex h-44 items-end justify-center overflow-hidden border-b bg-muted/10 pb-4" aria-hidden>
      <PixelMascot key={scale} pose={pose} className="pixel-grow w-auto" style={{ height: poseHeight(pose) * 3 * scale }} />
    </div>
  );
}

/** The landing's volume price as a slider over the data stored, with a switch between disk and S3.
    Rates are storage.disk_per_mb_hour and storage.s3_per_mb_hour, in billionths of a dollar. With
    one price for both, there's nothing to switch. */
export function VolumeSlider({ perMBHour: diskPerMBHour, s3PerMBHour }: { perMBHour: number; s3PerMBHour: number }) {
  const [stop, setStop] = useState(3);
  const [chosen, setChosen] = useState<StorageKind>("disk");
  const priced = diskPerMBHour !== s3PerMBHour;
  const kind = priced ? chosen : "disk";
  const shown = storageKinds[kind];
  const perMBHour = kind === "s3" ? s3PerMBHour : diskPerMBHour;
  const stored = storedStops[stop];
  const hourly = stored * perMBHour;
  const progress = (stop / (storedStops.length - 1)) * 100;

  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className="text-xl">Volumes</h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Persistent volume backed by ZFS and encrypted at rest. Keep your data across deploys and restarts, and pay only for the bytes stored.
        </p>

        {priced && (
          <div role="radiogroup" aria-label="Storage type" className="mt-6 inline-grid grid-cols-2 border bg-muted/30">
            {(Object.keys(storageKinds) as StorageKind[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setChosen(k)}
                onKeyDown={(e) => {
                  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    const next = k === "disk" ? "s3" : "disk";
                    setChosen(next);
                    e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-kind="${next}"]`)?.focus();
                  }
                }}
                tabIndex={kind === k ? 0 : -1}
                data-kind={k}
                className={cn(
                  "flex h-8 min-w-20 items-center justify-center gap-1.5 px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {storageKinds[k].label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-8 flex items-baseline justify-between gap-4">
          <label htmlFor="volume-stored" className="text-sm text-muted-foreground">
            Data stored
          </label>
        </div>
        <input
          id="volume-stored"
          type="range"
          min={0}
          max={storedStops.length - 1}
          step={1}
          value={stop}
          onChange={(e) => setStop(Number(e.target.value))}
          aria-valuetext={formatSize(stored)}
          className="mt-3 h-2 w-full cursor-pointer appearance-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-background [&::-moz-range-thumb]:bg-primary [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--primary)]"
          style={{
            background: `linear-gradient(to right, var(--primary), var(--brand-turquoise)) 0 / ${progress}% 100% no-repeat, var(--muted)`,
          }}
        />
        <div className="relative mt-2 h-4 font-mono text-[11px] text-muted-foreground" aria-hidden>
          {storedTicks.map((i) => {
            const at = (i / (storedStops.length - 1)) * 100;
            return (
              <span key={i} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${at}%` }}>
                {zfsSize(storedStops[i])}
              </span>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {perMBHour > 0 ? (
            <>
              <span className="text-4xl font-semibold tracking-tight">
                ${formatCredits(hourly * 24 * 30)}
                <span className="text-base font-normal text-muted-foreground">/month</span>
              </span>
              <span className="text-sm text-muted-foreground">${formatCreditsTrimmed(hourly)}/hour</span>
            </>
          ) : (
            <span className="text-4xl font-semibold tracking-tight">Free</span>
          )}
        </div>
        {perMBHour > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            ${formatCreditsTrimmed(GB * perMBHour * 24 * 30)}/GB/month · ${formatCreditsTrimmed(GB * perMBHour)}/GB/hour, counted by the MB
          </p>
        )}
        {priced && (
          <p className="mt-1 text-xs text-muted-foreground">
            {kind === "s3" ? "Disk" : "S3"}: {perGBMonth(kind === "s3" ? diskPerMBHour : s3PerMBHour)}
          </p>
        )}
      </div>

      <div className="min-w-0 border bg-card">
        <div className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon={shown.icon} />
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-medium">{shown.sample}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{shown.caption}</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 border border-primary/20 bg-primary/5 px-2 py-1 text-xs text-primary"><Lock className="size-3" aria-hidden="true" />Encrypted</span>
        </div>

        <VolumeMascot stop={stop} />

        <div className="grid items-center gap-5 px-5 py-8 sm:grid-cols-[1fr_auto_1fr] sm:px-6 sm:py-10">
          <div className="min-w-0 border bg-muted/20 p-5">
            <p className="text-xs text-muted-foreground">Data stored</p>
            <p className="mt-3 break-words font-mono text-3xl tracking-tight">{formatSize(stored)}</p>
            <p className="mt-2 text-xs text-muted-foreground">Your files on ZFS</p>
          </div>
          <ArrowRight className="size-5 justify-self-center text-primary max-sm:rotate-90" aria-hidden="true" />
          <div className="min-w-0 border border-primary/20 bg-primary/5 p-5">
            <p className="text-xs text-muted-foreground">Monthly storage cost</p>
            <p className="mt-3 break-words font-mono text-3xl tracking-tight text-primary">{perMBHour > 0 ? `$${formatCredits(hourly * 720)}` : "Free"}</p>
            <p className="mt-2 text-xs text-muted-foreground">Based on data stored</p>
          </div>
        </div>

        <div className="border-t bg-muted/30 px-5 py-3.5 text-xs leading-relaxed text-muted-foreground sm:px-6">
          Billed by the MB. The estimate assumes the same amount stored for 30 days.
        </div>
      </div>
    </div>
  );
}

// Made-up sample data for the illustration. Points are percentages of each chart's height.
const sampleCharts: { label: string; value: string; points: number[] }[] = [
  { label: "CPU usage", value: "12%", points: [18, 22, 16, 28, 24, 38, 30, 26, 44, 34, 28, 22, 30, 24, 20, 26] },
  { label: "Memory usage", value: "184 MB", points: [62, 64, 64, 66, 66, 66, 58, 58, 60, 60, 61, 61, 62, 40, 40, 41] },
  { label: "Network in", value: "384 B/s", points: [24, 78, 66, 60, 34, 30, 26, 20, 18, 18, 22, 28, 24, 20, 22, 20] },
  { label: "Network out", value: "512 B/s", points: [20, 30, 84, 66, 52, 28, 22, 18, 16, 34, 34, 18, 16, 32, 32, 16] },
  { label: "Volume usage", value: "128 MB", points: [70, 70, 70, 71, 71, 71, 72, 72, 72, 72, 73, 73, 73, 74, 74, 74] },
  { label: "Disk read", value: "64 B/s", points: [6, 6, 22, 8, 6, 6, 30, 10, 6, 6, 6, 18, 6, 6, 12, 6] },
];

const sampleLogs: { time: string; source: string; text: string }[] = [
  { time: "11:44:01", source: "Build", text: "Build finished in 18 s" },
  { time: "11:44:09", source: "Application", text: "Server listening on port 3000" },
  { time: "11:45:34", source: "HTTP", text: '"GET / HTTP/2.0" 200 8052 37ms' },
  { time: "11:45:35", source: "HTTP", text: '"GET /api/orders HTTP/2.0" 200 591 6ms' },
  { time: "11:45:37", source: "HTTP", text: '"POST /api/checkout HTTP/2.0" 201 262 62ms' },
  { time: "11:45:37", source: "Application", text: "Payment confirmed for order 8841" },
];

function SampleChart({ label, value, points }: (typeof sampleCharts)[number]) {
  const line = points.map((y, i) => `${(i / (points.length - 1)) * 100},${100 - y}`).join(" ");
  return (
    <div className="min-w-0 border bg-background p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs font-medium">{label}</span>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{value}</span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-3 h-20 w-full border-b">
        {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
        <polygon points={`0,100 ${line} 100,100`} fill="var(--primary)" opacity="0.14" />
        <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground"><span>11:45</span><span>12:15</span><span>12:45</span></div>
    </div>
  );
}

/** A service's Logs & Monitoring tab, redrawn with made-up data. */
function MonitoringIllustration() {
  return (
    <div ref={(el) => reveal(el)} className="mt-10 min-w-0 border bg-card shadow-sm" role="img" aria-label="A service's logs, filtered by source and searchable, above charts for CPU, memory, network, volume and disk.">
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-xs">
          <span className="text-muted-foreground">Source</span>
          {["Application", "HTTP", "Build"].map((source) => <span key={source} className="border bg-muted/40 px-2 py-0.5">{source}</span>)}
          <span className="ml-1 hidden items-center gap-1.5 border px-2 py-0.5 text-muted-foreground sm:inline-flex"><Search className="size-3" />Search logs</span>
          <span className="ml-auto border px-2 py-0.5 text-muted-foreground">Last 1 hour</span>
        </div>
        <div className="border-b px-4 py-3">
          <p className="mb-2 text-xs font-medium">Logs</p>
          <div className="grid gap-1 font-mono text-[11px] leading-relaxed">
            {sampleLogs.map((log, i) => (
              <p key={i} className="flex min-w-0 gap-3">
                <span className="shrink-0 text-muted-foreground">{log.time}</span>
                <span className="hidden w-20 shrink-0 text-primary sm:block">{log.source}</span>
                <span className="truncate">{log.text}</span>
              </p>
            ))}
          </div>
        </div>
        <div className="grid gap-3 bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {sampleCharts.map((chart) => <SampleChart key={chart.label} {...chart} />)}
        </div>
      </div>
    </div>
  );
}

const monitoringPoints: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: ScrollText, title: "Logs", body: "Read your application's output, its requests and its builds in one place. Filter by source, or search for what you need." },
  { icon: Activity, title: "Monitoring", body: "Follow CPU, memory, network, volume and disk use for each service, over the time range you choose." },
];

const domainPoints: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Globe, title: "Custom domains", body: "Serve a service on your own subdomain, with HTTPS set up for you." },
  { icon: Route, title: "Routes", body: "Send paths like /api to another service, on its address and your custom domains. Strip the path if that service doesn't expect it." },
  { icon: FileKey, title: "Bring your own certificate", body: "Upload any certificate that covers your domain, including a Cloudflare Origin Server certificate." },
  { icon: Cloud, title: "Cloudflare Proxy", body: "Keep Cloudflare in front of your service, with Cloudflare Proxy turned on." },
];

const sampleRoutes: { path: string; service: string; strip?: boolean }[] = [
  { path: "/api", service: "backend", strip: true },
  { path: "/docs", service: "docs" },
  { path: "/", service: "web" },
];

/** A service's routes on a custom domain, as the console draws them, with made-up names. */
function RoutesIllustration() {
  return (
    <div ref={(el) => reveal(el)} className="min-w-0 border bg-card p-5 shadow-sm sm:p-6" role="img" aria-label="The domain app.example.com sending /api to a backend service and /docs to a docs service, with everything else going to the web service.">
      <div aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center bg-primary/10 text-primary"><Globe className="size-3.5" /></span>
            <span className="truncate font-mono text-sm font-medium">app.example.com</span>
          </span>
          <span className="flex flex-wrap gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1.5 border border-primary/20 bg-primary/5 px-2 py-1 text-primary"><Lock className="size-3" />HTTPS</span>
            <span className="inline-flex items-center gap-1.5 border px-2 py-1 text-muted-foreground"><Cloud className="size-3" />Cloudflare Proxy</span>
          </span>
        </div>
        <ul className="mt-1">
          {sampleRoutes.map((route, i) => {
            const last = i === sampleRoutes.length - 1;
            return (
              <li key={route.path} className="relative pl-8 pt-2">
                <span className={cn("absolute left-3 top-0 w-px bg-primary/30", last ? "h-[calc(50%+0.25rem)]" : "h-full")} />
                <span className="absolute left-3 top-[calc(50%+0.25rem)] h-px w-5 bg-primary/30" />
                <div className={cn("flex min-w-0 items-center gap-2.5 px-3 py-2.5 text-sm", !last && "border bg-background")}>
                  <span className="font-mono font-medium text-primary">{route.path}</span>
                  <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate font-medium">{route.service}</span>
                  {route.strip && <span className="shrink-0 text-xs text-muted-foreground">Strip path</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * The three deploy steps, with the mascot walking across them as the section scrolls by: it holds
 * a branch over Check out, wears a hard hat over Build and rains over Roll out. On a narrow screen
 * the cards stack, and each shows its pose in its own corner instead.
 */
function DeployFlow() {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      // How far the cards have moved up the screen, from 85% of its height to 30%.
      const progress = (window.innerHeight * 0.85 - box.top) / (window.innerHeight * 0.55);
      setAt(Math.max(0, Math.min(steps.length - 1, Math.floor(progress * steps.length))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div ref={ref} className="min-w-0">
      <div className="relative hidden h-20 sm:block" aria-hidden>
        <div className="pixel-glide absolute bottom-0 -translate-x-1/2" style={{ left: `${((at + 0.5) / steps.length) * 100}%`, transitionProperty: "left" }}>
          <PixelMascot pose={steps[at].pose} className="w-auto" style={{ height: poseHeight(steps[at].pose) * 3 }} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map((step, i) => (
          <article key={step.title} className={cn("relative border bg-card p-5 transition-colors", i === at && "sm:border-primary/50")}>
            <div className="flex items-center justify-between"><IconTile icon={step.icon} /><span className="font-mono text-xs text-muted-foreground">0{i + 1}</span></div>
            <PixelMascot pose={step.pose} className="absolute top-3 right-12 w-auto sm:hidden" style={{ height: poseHeight(step.pose) * 2 }} />
            <h3 className="mt-5 font-medium">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function LandingLead() {
  return (
    <>
      <section id="deploy" className="scroll-mt-14 border-b">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
            <SectionHeading eyebrow="The deployment flow" title="From commit to serving traffic.">Keep your workflow. We handle the build and rollout.</SectionHeading>
            <DeployFlow />
          </div>
        </div>
      </section>
      <section id="features" className="scroll-mt-14 border-b">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <SectionHeading eyebrow="One platform" title="Build the whole application.">The web service is just the beginning. Connect the rest without leaving your project.</SectionHeading>
          <div className="mt-8 grid border bg-card sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => <article key={feature.title} className="group relative border-b border-r p-6"><PixelMascot pose={feature.pose} hop className="absolute top-3 right-5 w-auto" style={{ height: poseHeight(feature.pose, true) * 3 }} /><IconTile icon={feature.icon} /><h3 className="mt-5 font-medium">{feature.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p></article>)}
          </div>
        </div>
      </section>
      <section id="monitoring" className="scroll-mt-14 border-b">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
            <SectionHeading eyebrow="Logs & Monitoring" title="See what your services are doing.">Ready from the first deploy, with nothing to install or set up.</SectionHeading>
            <div className="grid gap-6 sm:grid-cols-2">
              {monitoringPoints.map((point) => <div key={point.title}><IconTile icon={point.icon} /><h3 className="mt-4 font-medium">{point.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{point.body}</p></div>)}
            </div>
          </div>
          <MonitoringIllustration />
        </div>
      </section>
      <section id="domains" className="scroll-mt-14 border-b">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-16 sm:py-20 lg:grid-cols-2">
          <div className="min-w-0">
            <SectionHeading eyebrow="Domains & routes" title="Your domain, your paths.">Put your services behind one address, and decide which one answers each path.</SectionHeading>
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {domainPoints.map((point) => <div key={point.title}><IconTile icon={point.icon} /><h3 className="mt-4 font-medium">{point.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{point.body}</p></div>)}
            </div>
          </div>
          <RoutesIllustration />
        </div>
      </section>
    </>
  );
}

export function LandingRest() {
  return (
    <>
      <section id="freebsd" className="scroll-mt-14 border-b">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-6 py-16 md:grid-cols-2">
          <div><SectionHeading eyebrow="FreeBSD underneath" title="A separate space for every service.">Each service runs in its own jail, with its own files and network address. Source code is mounted read-only; persistent data belongs on attached ZFS volumes.</SectionHeading><a href="https://www.freebsd.org/" className="mt-6 inline-flex items-center gap-2 text-sm font-medium hover:underline">Meet FreeBSD <ArrowRight className="size-4" /></a></div>
          <div className="flex flex-col gap-6 border bg-muted/20 p-8"><img src={freebsdLogo} alt="FreeBSD" className="h-14 w-auto self-start dark:hidden" /><img src={freebsdLogoOnDark} alt="FreeBSD" className="hidden h-14 w-auto self-start dark:block" /><div className="grid grid-cols-3 gap-3">{["web", "worker", "database"].map((name) => <div key={name} className="min-w-0 border bg-background p-3"><PeekingHouse delay={["web", "worker", "database"].indexOf(name) * 1.6} className="w-auto" style={{ height: 17 * 3 }} /><p className="mt-3 truncate font-mono text-xs">{name}</p><p className="mt-1 text-xs text-muted-foreground">Own jail</p></div>)}</div><p className="text-xs text-muted-foreground">Isolated services. Explicit connections. Persistent volumes.</p></div>
        </div>
      </section>
      <section className="hop-on-link border-b bg-primary/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-8 px-6 py-16"><div className="flex items-center gap-6"><PixelMascot pose="wave" hop className="hidden h-24 w-auto shrink-0 sm:block" /><div><h2 className="text-3xl font-medium tracking-tight sm:text-4xl">Your next project starts here.</h2><p className="mt-3 text-muted-foreground">Bring a repository, a source file, or a database to run.</p></div></div><a href="/app/login#signup" className="pixel-corners inline-flex h-11 items-center gap-3 bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/85">Start building <ArrowRight className="size-4" /></a></div>
      </section>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-muted-foreground"><a href="/" className="flex items-center gap-2 text-sm font-semibold text-foreground"><Logo className="h-5 w-auto" />angelcloud</a><nav className="flex gap-6" aria-label="Footer"><a href="#sizes" className="hover:text-foreground">Pricing</a><a href="/app" className="hover:text-foreground">Console</a><a href="https://www.freebsd.org/" className="hover:text-foreground">FreeBSD</a></nav></footer>
    </>
  );
}
