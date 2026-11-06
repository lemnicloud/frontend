import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Copy, GitBranch, Hammer, HardDrive, KeyRound, Network, Package, Rocket, Workflow } from "lucide-react";
import { Logo } from "@/components/logo";
import { formatCredits, formatCreditsTrimmed } from "@/lib/format";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

// The landing page around landing.html's header, hero and sizes: LandingLead renders between
// the hero and the sizes, LandingRest after them.

const steps: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: GitBranch, title: "Check out", body: "angelcloud fetches your repository and checks out the branch or tag you choose." },
  { icon: Hammer, title: "Build", body: "Your build script runs if you have one. If it fails, the release that's running keeps serving." },
  { icon: Rocket, title: "Roll out", body: "New copies start on the new release, and each old one stops once its replacement is healthy." },
];

const features: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: KeyRound, title: "Environment variables", body: "Set configuration and secrets in one place. Secret values can't be read back, and saving rolls out a new release." },
  { icon: Copy, title: "Scale out or up", body: "Run more copies of a service, or move it to a bigger size. Traffic is balanced across the copies." },
  { icon: HardDrive, title: "Volumes", body: "Attach a disk at a path like /srv/data. Its data outlives deploys, restarts and the service itself." },
  { icon: Network, title: "Private networks", body: "Connect services by names like api.backend.internal, and keep databases off the public internet." },
  { icon: Workflow, title: "Workers", body: "Leave the port empty and a service runs in the background, with no public URL." },
  { icon: Package, title: "Ready-made apps", body: "Start a database like PostgreSQL without a repository, kept private to its network." },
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
      <p className="text-sm font-medium text-primary">{eyebrow}</p>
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
// Volume sizes the example reserves: the smallest that leaves a quarter free.
const quotaStops = [1, 2, 5, 10, 25, 50, 100, 250].map((n) => n * GB);
const poolBlocks = 40;

function formatSize(mb: number) {
  if (mb < GB) return `${mb} MB`;
  return mb < 1024 * GB ? `${mb / GB} GB` : `${mb / (1024 * GB)} TB`;
}

// The way zfs list prints sizes: 512M, 10G, 1T.
function zfsSize(mb: number) {
  return formatSize(mb).replace(/ (.)B$/, "$1");
}

/** The landing's volume price as a slider over the data stored. perMBHour is credits.per_mb_hour, in billionths of a dollar. */
export function VolumeSlider({ perMBHour }: { perMBHour: number }) {
  const [stop, setStop] = useState(3);
  const stored = storedStops[stop];
  const quota = quotaStops.find((q) => q >= stored * 1.25) ?? quotaStops[quotaStops.length - 1];
  const filled = Math.max(1, Math.round((stored / quota) * poolBlocks));
  const hourly = stored * perMBHour;
  const progress = (stop / (storedStops.length - 1)) * 100;

  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className="text-xl">Volumes</h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Backed by ZFS. Each volume is its own dataset that can grow up to the size you reserve, and you pay only for the bytes stored.
        </p>

        <div className="mt-8 flex items-baseline justify-between gap-4">
          <label htmlFor="volume-stored" className="text-sm text-muted-foreground">
            Data stored
          </label>
          <span className="font-mono text-2xl font-semibold tracking-tight">{formatSize(stored)}</span>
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
      </div>

      <div className="min-w-0 border bg-card">
        <div className="flex items-center justify-between gap-4 border-b px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <IconTile icon={HardDrive} />
            <div className="min-w-0">
              <p className="truncate font-mono text-sm font-medium">pgdata</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Persistent volume</p>
            </div>
          </div>
          <span className="border px-2 py-1 font-mono text-[11px] text-muted-foreground">ZFS</span>
        </div>

        <div className="px-5 py-7 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Data stored</p>
              <p className="mt-2 font-mono text-4xl tracking-tight">{formatSize(stored)}</p>
            </div>
            <div className="pb-1 text-right">
              <p className="font-mono text-sm">{formatSize(quota)} capacity</p>
              <p className="mt-1 text-xs text-muted-foreground">{Math.round((stored / quota) * 100)}% used</p>
            </div>
          </div>

          <div className="mt-6 flex h-14 gap-1" role="img" aria-label={`${formatSize(stored)} stored, ${formatSize(quota - stored)} available, ${formatSize(quota)} total capacity`}>
            {Array.from({ length: poolBlocks }, (_, i) => (
              <span
                key={i}
                className={`min-w-0 flex-1 motion-safe:transition-colors motion-safe:duration-300 ${i < filled ? "bg-primary" : "bg-primary/10"}`}
                aria-hidden="true"
              />
            ))}
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 bg-primary" aria-hidden="true" />Stored</dt>
              <dd className="mt-2 font-mono">{formatSize(stored)}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">Billed by the MB</dd>
            </div>
            <div className="border-l pl-5">
              <dt className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-2 bg-primary/15" aria-hidden="true" />Available</dt>
              <dd className="mt-2 font-mono">{formatSize(quota - stored)}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">No charge until used</dd>
            </div>
          </dl>
        </div>

        <div className="flex items-start gap-2.5 border-t bg-muted/30 px-5 py-3.5 text-xs leading-relaxed text-muted-foreground sm:px-6">
          <HardDrive className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <p>Reserve room to grow. Pay only for what you store.</p>
        </div>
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
            <div className="grid gap-4 sm:grid-cols-3">
              {steps.map((step, i) => <article key={step.title} className="border bg-card p-5"><div className="flex items-center justify-between"><IconTile icon={step.icon} /><span className="font-mono text-xs text-muted-foreground">0{i + 1}</span></div><h3 className="mt-5 font-medium">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p></article>)}
            </div>
          </div>
        </div>
      </section>
      <section id="features" className="scroll-mt-14 border-b">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <SectionHeading eyebrow="One platform" title="Build the whole application.">The web service is just the beginning. Connect the rest without leaving your project.</SectionHeading>
          <div className="mt-8 grid border bg-card sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => <article key={feature.title} className="border-b border-r p-6"><IconTile icon={feature.icon} /><h3 className="mt-5 font-medium">{feature.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p></article>)}
          </div>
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
          <div className="flex flex-col gap-6 border bg-muted/20 p-8"><img src={freebsdLogo} alt="FreeBSD" className="h-14 w-auto self-start dark:hidden" /><img src={freebsdLogoOnDark} alt="FreeBSD" className="hidden h-14 w-auto self-start dark:block" /><div className="grid grid-cols-3 gap-3">{["web", "worker", "database"].map((name) => <div key={name} className="min-w-0 border bg-background p-3"><Package className="size-4 text-primary" /><p className="mt-3 truncate font-mono text-xs">{name}</p><p className="mt-1 text-xs text-muted-foreground">Own jail</p></div>)}</div><p className="text-xs text-muted-foreground">Isolated services. Explicit connections. Persistent volumes.</p></div>
        </div>
      </section>
      <section className="border-b bg-primary/5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-8 px-6 py-16"><div><h2 className="text-3xl font-medium tracking-tight sm:text-4xl">Your next project starts here.</h2><p className="mt-3 text-muted-foreground">Bring a repository, a source file, or a database to run.</p></div><a href="/app/login#signup" className="pixel-corners inline-flex h-11 items-center gap-3 bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/85">Start building <ArrowRight className="size-4" /></a></div>
      </section>
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-muted-foreground"><a href="/" className="flex items-center gap-2 text-sm font-semibold text-foreground"><Logo className="h-5 w-auto" />angelcloud</a><nav className="flex gap-6" aria-label="Footer"><a href="#sizes" className="hover:text-foreground">Pricing</a><a href="/app" className="hover:text-foreground">Console</a><a href="https://www.freebsd.org/" className="hover:text-foreground">FreeBSD</a></nav></footer>
    </>
  );
}
