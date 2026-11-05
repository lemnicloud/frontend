import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Copy, GitBranch, Hammer, HardDrive, KeyRound, Network, Package, Rocket, Workflow } from "lucide-react";
import { Logo } from "@/components/logo";
import { formatCredits, formatCreditsTrimmed } from "@/lib/format";
import freebsdLogo from "@/assets/freebsd.svg";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";

// The landing page around landing.html's header, hero and sizes: LandingLead renders between
// the hero and the sizes, LandingRest after them.

const steps: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: GitBranch, title: "Check out", body: "angelcloud fetches your repository over HTTPS and checks out the branch or tag you choose." },
  { icon: Hammer, title: "Build", body: "Your build script runs if you have one. If it fails, the release that's running keeps serving." },
  { icon: Rocket, title: "Roll out", body: "New copies start on the new release, and each old one stops once its replacement is healthy." },
];

const features: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: KeyRound, title: "Environment variables", body: "Set configuration and secrets in one place. Secret values can't be read back, and saving rolls out a new release." },
  { icon: Copy, title: "Scale out or up", body: "Run more copies of a service, or move it to a bigger size. Traffic is balanced across the copies." },
  { icon: HardDrive, title: "Volumes", body: "Attach a disk at a path like /srv/data. Its data outlives deploys, restarts and the service itself." },
  { icon: Network, title: "Private networks", body: "Services in a network reach each other by name, like api.backend.internal. Nothing outside can." },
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
const storedStops = [128, 256, 512, GB, 2 * GB, 5 * GB, 10 * GB, 25 * GB, 50 * GB, 100 * GB, 250 * GB, 500 * GB, 1024 * GB];
const storedTicks = [0, 3, 6, 9, 12];
// Volume sizes the example reserves: the smallest that leaves a quarter free.
const quotaStops = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1024, 2048].map((n) => n * GB);
const poolBlocks = 48;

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
  const [stop, setStop] = useState(6);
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

      <div className="min-w-0 border border-border bg-background">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden>
            <span className="size-2 bg-border" />
            <span className="size-2 bg-border" />
            <span className="size-2 bg-border" />
          </div>
          <span className="font-mono text-xs text-muted-foreground">angel · zfs list</span>
        </div>
        <div className="px-4 py-4 font-mono text-xs">
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 text-muted-foreground">
            <span>NAME</span>
            <span className="w-12 text-right">USED</span>
            <span className="w-12 text-right">QUOTA</span>
          </div>
          <div className="mt-1 grid grid-cols-[1fr_auto_auto] gap-x-6">
            <span className="truncate">volumes/pgdata</span>
            <span className="w-12 text-right text-primary">{zfsSize(stored)}</span>
            <span className="w-12 text-right">{zfsSize(quota)}</span>
          </div>
          <div className="mt-5 grid grid-cols-12 gap-1" role="img" aria-label={`${formatSize(stored)} used of a ${formatSize(quota)} volume`}>
            {Array.from({ length: poolBlocks }, (_, i) => (
              <span
                key={i}
                className="aspect-square motion-safe:transition-colors motion-safe:duration-300"
                style={{
                  background:
                    i < filled ? `color-mix(in oklch, var(--brand-turquoise) ${(i / (poolBlocks - 1)) * 100}%, var(--primary))` : "var(--muted)",
                  transitionDelay: `${i * 6}ms`,
                }}
              />
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            Reserved <span className="text-foreground">{formatSize(quota)}</span>
          </span>
          <span>
            Billed for <span className="text-foreground">{formatSize(stored)}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function LandingLead() {
  return (
    <>
      <section id="deploy" className="scroll-mt-14 border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <SectionHeading eyebrow="How it works" title="From a repository to a running service">
            Deploy from the console. Every release is a commit you can see, and the service stays up while it rolls out.
          </SectionHeading>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <article key={s.title} ref={(el) => reveal(el, i * 90)} className="border border-border bg-background p-6">
                <IconTile icon={s.icon} />
                <h3 className="mt-5 text-base">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="scroll-mt-14 border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <SectionHeading eyebrow="Features" title="Everything a service needs" />
          <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <article key={f.title} ref={(el) => reveal(el, (i % 3) * 90)}>
                <IconTile icon={f.icon} />
                <h3 className="mt-4 text-base">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="freebsd" className="scroll-mt-14 border-b border-border bg-muted/40">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-2xl">
            <SectionHeading eyebrow="Built on FreeBSD" title="A jail for every service">
              FreeBSD is an operating system made for servers. angelcloud runs each service in its own jail, with its own files and its own network address, kept apart from every other service.
            </SectionHeading>
            <p className="mt-3 text-muted-foreground">
              Your code is read-only inside the jail. A service writes only to the volumes you attach.
            </p>
          </div>
          <a ref={(el) => reveal(el, 120)} href="https://www.freebsd.org/" aria-label="FreeBSD" className="inline-flex shrink-0 justify-self-start md:justify-self-end">
            <img src={freebsdLogo} alt="" className="h-14 w-auto sm:h-16 dark:hidden" />
            <img src={freebsdLogoOnDark} alt="" className="hidden h-14 w-auto sm:h-16 dark:block" />
          </a>
        </div>
      </section>
    </>
  );
}

export function LandingRest() {
  return (
    <>
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div ref={(el) => reveal(el)} className="relative overflow-hidden border border-border bg-background px-8 py-12 sm:px-12">
            <div aria-hidden className="brand-gradient pointer-events-none absolute -right-24 -bottom-24 size-72 opacity-15 blur-3xl" />
            <div className="relative flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-5">
                <Logo className="hidden h-12 w-auto sm:block" />
                <div>
                  <h2 className="text-3xl">Deploy your first service</h2>
                  <p className="mt-2 text-muted-foreground">Create an account, point it at a repository, and deploy.</p>
                </div>
              </div>
              <a
                className="pixel-corners inline-flex h-10 shrink-0 items-center justify-center bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
                href="/app/login#signup"
              >
                Get started
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <a href="/" className="flex items-center gap-2 font-semibold text-foreground">
            <Logo className="h-4 w-auto" />
            angelcloud
          </a>
          <nav className="flex items-center gap-6" aria-label="Footer">
            <a className="transition-colors hover:text-foreground" href="https://www.freebsd.org/">FreeBSD</a>
          </nav>
        </div>
      </footer>
    </>
  );
}
