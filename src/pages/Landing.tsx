import { useEffect, useId, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Activity, ArrowRight, ArrowUp, Check, Cloud, Copy, Database, FileCode, FileKey, GitBranch, Globe, Hammer, HardDrive, KeyRound, LoaderCircle, Lock, Moon, Network, Package, Plug, Rocket, Route, ScrollText, ShieldCheck, Sparkles, Sun, Workflow } from "lucide-react";
import { pixelRuns } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import { PeekingHouse, PixelMascot, PixelPuff, poseAnchor, poseHeight, type Pose } from "@/components/pixel-scene";
import { LiveMonitoring } from "@/components/live-monitoring";
import peekImg from "@/assets/hero/peek.webp";
import peekImg2x from "@/assets/hero/peek@2x.webp";
import duckImg from "@/assets/hero/duck.webp";
import duckImg2x from "@/assets/hero/duck@2x.webp";
import popImg from "@/assets/hero/pop.webp";
import popImg2x from "@/assets/hero/pop@2x.webp";
import freebsdLogoOnDark from "@/assets/freebsd-on-dark.svg";
import { AscendBeam, AscendPillars, AscendSeam, Horizon, LavaFloor, SkyPuffs } from "@/components/descent";
import { CloudSeaBand } from "@/components/heaven-sky";
import { IconTile } from "@/components/icon-tile";
import { formatCredits, formatCreditsTrimmed } from "@/lib/format";
import { cn } from "@/lib/utils";
import { mcpURL } from "@/lib/mcp";
import { MCP_DEMO_MAX_INPUT, MCP_DEMO_THINK_MS, mcpDemoReply } from "@/lib/mcp-demo-chat";

// The landing page around landing.html's header, hero, runtimes and sizes, as a descent from
// heaven to the FreeBSD underworld (see components/descent.tsx). LandingLead renders the heaven
// sections after the hero, down to the deployment flow; then come the server-rendered runtimes and
// sizes, and LandingHorizon, the sunset. LandingRest is the underworld, one screen: FreeBSD
// underneath, down to the lava. LandingClose is the closing card, rising back up, and the footer.

const steps: { icon: LucideIcon; title: string; body: string; pose: Pose }[] = [
  { icon: GitBranch, pose: "branch", title: "Check out", body: "angelbase fetches your repository and checks out the branch or tag you choose." },
  { icon: Hammer, pose: "hardhat", title: "Build", body: "Your build script runs if you have one. If it fails, the release that's running keeps serving." },
  { icon: Rocket, pose: "rain", title: "Roll out", body: "New copies start on the new release, and each old one stops once its replacement is healthy." },
];

const features: { icon: LucideIcon; title: string; body: string; pose: Pose }[] = [
  { icon: KeyRound, pose: "lock", title: "Environment variables", body: "Set configuration and secrets in one place. Secret values can't be read back, and saving rolls out a new release." },
  { icon: Copy, pose: "scale", title: "Scale out, up or to zero", body: "Run more copies of a service, or move it to a bigger size. Or choose On-demand, and a web service sleeps when idle and wakes on traffic." },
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

function HostLine({ label, host, live }: { label: string; host: string; live?: boolean }) {
  return (
    <div className="flex min-w-0 items-start gap-3 py-2">
      <span className={cn("mt-1.5 size-1.5 shrink-0", live ? "bg-primary live" : "bg-success")} aria-hidden />
      <span className="w-24 shrink-0 pt-px text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 font-mono text-sm wrap-anywhere text-foreground">{host}</span>
    </div>
  );
}

/** Production and dev hostnames under the illustrative scene. */
export function HeroHosts({ production, dev }: { production: string; dev: string }) {
  return (
    <div className="divide-y">
      <HostLine label="production" host={production} />
      <HostLine label="dev" host={dev} live />
    </div>
  );
}

/** Switches the page between light and dark. The icon is the mode that's showing. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <Button variant="ghost" size="icon" aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={() => setTheme(dark ? "light" : "dark")}>
      <Sun className="dark:hidden" />
      <Moon className="hidden dark:block" />
    </Button>
  );
}

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div ref={(el) => reveal(el)} className="max-w-2xl">
      <p className="eyebrow flex items-center gap-2 text-sm font-medium text-primary"><PixelPuff className="h-1.5 w-auto shrink-0 opacity-70" />{eyebrow}</p>
      <h2 className="mt-2 text-3xl">{title}</h2>
      {children && <p className="mt-3 text-muted-foreground">{children}</p>}
    </div>
  );
}

const GB = 1024;
// Slider stops, in MiB of data stored.
const storedStops = [100, 250, 500, GB, 2 * GB, 5 * GB, 10 * GB, 25 * GB, 50 * GB, 100 * GB];
const storedTicks = [0, 3, 6, 9];

function formatSize(mb: number) {
  if (mb < GB) return `${mb} MiB`;
  return mb < 1024 * GB ? `${mb / GB} GiB` : `${mb / (1024 * GB)} TiB`;
}

const storageKinds = {
  disk: { label: "Disk" },
  s3: { label: "S3" },
} as const;
type StorageKind = keyof typeof storageKinds;

// The volume beside the slider, in pixels: a drive, or a bucket with S3. "O" is the outline, "t"
// the drive's lid and "i" the inside, which fills from the bottom with the data stored.
const DRIVE = [
  "......OOOOOOOO......",
  "...OOOttttttttOOO...",
  ".OOttttttttttttttOO.",
  "OttttttttttttttttttO",
  "OOOttttttttttttttOOO",
  "OiiOOOttttttttOOOiiO",
  "OiiiiiOOOOOOOOiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  "OiiiiiiiiiiiiiiiiiiO",
  ".OOiiiiiiiiiiiiiiOO.",
  "...OOOiiiiiiiiOOO...",
  "......OOOOOOOO......",
];
const BUCKET = [
  "OOOOOOOOOOOOOOOOOOOO",
  "OttttttttttttttttttO",
  "OOOOOOOOOOOOOOOOOOOO",
  ".OiiiiiiiiiiiiiiiiO.",
  ".OiiiiiiiiiiiiiiiiO.",
  "..OiiiiiiiiiiiiiiO..",
  "..OiiiiiiiiiiiiiiO..",
  "..OiiiiiiiiiiiiiiO..",
  "...OiiiiiiiiiiiiO...",
  "...OiiiiiiiiiiiiO...",
  "...OiiiiiiiiiiiiO...",
  "....OiiiiiiiiiiO....",
  "....OiiiiiiiiiiO....",
  "....OiiiiiiiiiiO....",
  ".....OiiiiiiiiO.....",
  ".....OOOOOOOOOO.....",
];
// Screen pixels per art pixel: 3, like the jails' houses. The mascot beside it is drawn at 1, like everywhere else on the page.
const VOLUME_PX = 3;
const MASCOT_PX = 1;

function VolumeIllustration({ kind, stop }: { kind: StorageKind; stop: number }) {
  const clip = `volume-inside-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const rows = kind === "s3" ? BUCKET : DRIVE;
  const w = rows[0].length;
  const top = rows.findIndex((r) => r.includes("i"));
  const bottom = rows.length - 1 - [...rows].reverse().findIndex((r) => r.includes("i"));
  const depth = bottom - top + 1;
  // At least a row, so the smallest volume still shows.
  const filled = Math.max(1, Math.ceil(((stop + 1) / storedStops.length) * depth));
  const level = { transform: `translateY(${depth - filled}px)` };
  return (
    <div className="flex items-end gap-3" aria-hidden>
      <svg viewBox={`0 0 ${w} ${rows.length}`} width={w * VOLUME_PX} height={rows.length * VOLUME_PX} shapeRendering="crispEdges">
        <defs>
          <clipPath id={clip}>
            {pixelRuns(rows, { i: "i" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" />)}
          </clipPath>
        </defs>
        {pixelRuns(rows, { i: "var(--muted)", t: "color-mix(in oklab, var(--primary) 25%, var(--card))" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
        <g clipPath={`url(#${clip})`}>
          <rect className="volume-fill" x="0" y={top} width={w} height={depth} fill="var(--brand-turquoise)" fillOpacity="0.6" style={level} />
          <rect className="volume-fill" x="0" y={top} width={w} height="1" fill="var(--brand-turquoise)" style={level} />
        </g>
        {pixelRuns(rows, { O: "#7a62d6" }).map((r) => <rect key={r.key} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
      </svg>
      <PixelMascot pose="lock" className="w-auto" style={{ height: poseHeight("lock") * MASCOT_PX }} />
    </div>
  );
}

/** The volume being priced, in the calculator's side panel: its icon and that it's encrypted, the
    drive (or bucket) filling up with the mascot beside it, keeping it secret (a wink, a finger to
    her lips, a padlock), then its name. */
function VolumePreview({ kind, stop }: { kind: StorageKind; stop: number }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between">
        <IconTile icon={kind === "s3" ? Cloud : HardDrive} />
        <span className="inline-flex items-center gap-1.5 border border-primary/20 bg-primary/5 px-2 py-1 text-xs text-primary"><Lock className="size-3" aria-hidden="true" />Encrypted</span>
      </div>
      <div className="mt-5 flex flex-1 items-center justify-center">
        <VolumeIllustration kind={kind} stop={stop} />
      </div>
      <p className="mt-4 font-mono text-sm font-medium">pgdata</p>
      <p className="mt-1 text-sm text-muted-foreground">Persistent volume{kind === "s3" ? " + S3" : ""}</p>
    </div>
  );
}

/** The landing's volume price as a slider over the data stored, with a switch between disk and S3,
    in a card like the routes card. Rates are storage.disk_per_mb_hour and storage.s3_per_mb_hour, in
    billionths of a dollar. With one price for both, there's nothing to switch. exportPerMB
    (storage.export_per_mb) prices one export of the data stored. */
export function VolumeSlider({ perMBHour: diskPerMBHour, s3PerMBHour, exportPerMB = 0 }: { perMBHour: number; s3PerMBHour: number; exportPerMB?: number }) {
  const [stop, setStop] = useState(3);
  const [chosen, setChosen] = useState<StorageKind>("disk");
  const priced = diskPerMBHour !== s3PerMBHour;
  const kind = priced ? chosen : "disk";
  const perMBHour = kind === "s3" ? s3PerMBHour : diskPerMBHour;
  const stored = storedStops[stop];
  const hourly = stored * perMBHour;
  // Under a cent a month (100 MiB on disk is $0.00432), whole cents would round it to $0.00.
  const monthly = hourly * 24 * 30;
  const progress = (stop / (storedStops.length - 1)) * 100;

  return (
    <div className="min-w-0">
      <h3 className="text-xl">Volumes</h3>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Persistent volume backed by ZFS and encrypted at rest. Keep your data across deploys and restarts, and pay only for the bytes stored.
      </p>
      <div className="mt-6 grid min-w-0 border bg-card shadow-sm lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="volume-stored" className="text-sm font-medium">Data stored</label>
            {priced && (
              <div role="radiogroup" aria-label="Storage type" className="inline-grid grid-cols-2 border bg-background p-0.5">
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
                      "volume-kind flex h-7 min-w-16 items-center justify-center px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      kind !== k && "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {storageKinds[k].label}
                  </button>
                ))}
              </div>
            )}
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
            className="volume-range mt-6 h-1.5 w-full cursor-pointer appearance-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            style={{
              background: `linear-gradient(var(--primary), var(--primary)) 0 / ${progress}% 100% no-repeat, var(--muted)`,
            }}
          />
          <div className="relative mt-2.5 h-4 text-xs whitespace-nowrap text-muted-foreground tabular-nums" aria-hidden>
            {storedTicks.map((i) => {
              const at = (i / (storedStops.length - 1)) * 100;
              return (
                <span key={i} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${at}%` }}>
                  {formatSize(storedStops[i])}
                </span>
              );
            })}
          </div>

          {/* The estimate: what it costs a month, then by the hour and what's stored. */}
          <div className="mt-8 border-t pt-5" aria-live="polite">
            {perMBHour > 0 ? (
              <>
                <p className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold tracking-tight tabular-nums">${monthly >= 10000000 ? formatCredits(monthly) : formatCreditsTrimmed(monthly)}</span>
                  <span className="text-sm text-muted-foreground">/ month</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground tabular-nums">${formatCreditsTrimmed(hourly)} an hour for {formatSize(stored)} stored</p>
              </>
            ) : (
              <p className="text-3xl font-semibold tracking-tight">Free</p>
            )}
            {exportPerMB > 0 && (
              <p className="mt-3 text-xs text-muted-foreground tabular-nums">
                Off-host export of this data: <span className="text-foreground">${formatCreditsTrimmed(stored * exportPerMB)}</span> each
              </p>
            )}
          </div>
        </div>
        <div className="min-w-0 border-t bg-background p-5 sm:p-6 lg:border-t-0 lg:border-l">
          <VolumePreview kind={kind} stop={stop} />
        </div>
      </div>
    </div>
  );
}

// What the Logs & Monitoring section promises, next to the illustration.
const monitoringPoints: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: ScrollText, title: "Logs", body: "Every request at the edge, your app's output and each build, in one stream. Filter by source, or search for what you need." },
  { icon: Activity, title: "Monitoring", body: "CPU, memory, network, disk I/O and volume use at a glance, then over the last 15 minutes, hour or day." },
];

const domainPoints: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Globe, title: "Custom domains", body: "Serve a service on your own domain, with HTTPS set up for you." },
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

/** CSS left and top, in screen pixels at one per mascot pixel, that put her cloud's bottom middle on a point. */
function anchorStyle(pose: Pose, scale = 1) {
  const { left, top } = poseAnchor(pose);
  return { left: left * scale, top: top * scale };
}

type Peek = "peek" | "duck" | "pop";
/** Grok's picture of each pose (dev/hero/export.py), at 1x and 2x. */
type PeekArt = { src: string; src2x: string; w: number; h: number; edge: number; left: number };
/** Grok's picture of each pose at 1x and 2x (dev/hero/export.py, which prints the numbers): its CSS size, how
    far down it the demo window's top edge falls (the rows above are her, the rest her hands hanging over the
    frame), and its left offset in her box, which puts her head over the box's middle. */
const PEEKS: Record<Peek, PeekArt> = {
  peek: { src: peekImg, src2x: peekImg2x, w: 350, h: 158, edge: 152.4, left: -113 },
  duck: { src: duckImg, src2x: duckImg2x, w: 291, h: 128, edge: 119.2, left: -82 },
  pop: { src: popImg, src2x: popImg2x, w: 350, h: 158, edge: 152.4, left: -113 },
};
/** Her box's width in CSS pixels, over Deploy. */
const PEEK_WIDTH = 150;

/**
 * The girl peeking over the top of the hero's demo window, the window hiding the rest of her. She watches
 * the code; while they type she ducks to read along; with the pointer or focus on Deploy she pops up
 * with a wink and a peace sign; left alone for a while she ducks down, and comes back when they do.
 * form is the demo. The window is hidden on a narrow screen, and so is she.
 */
export function DemoPerch({ form }: { form: HTMLElement }) {
  const [pose, setPose] = useState<Peek>("peek");
  useEffect(() => {
    let over = false;
    let typing = 0;
    let idle = 0;
    const settle = () => setPose(over ? "pop" : "peek");
    const doze = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => setPose("duck"), 30000);
    };
    const wake = () => {
      setPose((p) => (p === "duck" && !typing ? "peek" : p));
      doze();
    };
    const onKey = () => {
      window.clearTimeout(typing);
      if (!over) setPose("duck");
      typing = window.setTimeout(() => {
        typing = 0;
        settle();
      }, 1600);
      doze();
    };
    const deploy = form.querySelector<HTMLElement>('[type="submit"]');
    const enter = () => {
      over = true;
      setPose("pop");
      doze();
    };
    const leave = () => {
      over = false;
      settle();
    };
    form.addEventListener("keydown", onKey);
    form.addEventListener("pointermove", wake);
    deploy?.addEventListener("pointerenter", enter);
    deploy?.addEventListener("pointerleave", leave);
    deploy?.addEventListener("focus", enter);
    deploy?.addEventListener("blur", leave);
    doze();
    return () => {
      window.clearTimeout(typing);
      window.clearTimeout(idle);
      form.removeEventListener("keydown", onKey);
      form.removeEventListener("pointermove", wake);
      deploy?.removeEventListener("pointerenter", enter);
      deploy?.removeEventListener("pointerleave", leave);
      deploy?.removeEventListener("focus", enter);
      deploy?.removeEventListener("blur", leave);
    };
  }, [form]);
  // Her wrapper's top is the window's top edge; the pictures hang up from it by their edge row, so the frame
  // cuts her there; the one for her pose shows. Over Deploy, at the right end of the title bar.
  return (
    <div className="peek-girl pointer-events-none absolute top-0 right-6 z-10 hidden lg:block" style={{ width: PEEK_WIDTH }} aria-hidden="true">
      {(Object.keys(PEEKS) as Peek[]).map((k) => (
        <img
          key={k}
          src={PEEKS[k].src}
          srcSet={`${PEEKS[k].src} 1x, ${PEEKS[k].src2x} 2x`}
          alt=""
          width={PEEKS[k].w}
          height={PEEKS[k].h}
          loading="eager"
          decoding="async"
          draggable={false}
          data-on={pose === k}
          className="peek-img absolute max-w-none select-none"
          style={{ top: -PEEKS[k].edge, left: PEEKS[k].left }}
        />
      ))}
    </div>
  );
}

/**
 * The three deploy steps, with the mascot walking across them as the section scrolls by: she holds
 * up a git branch over Check out, swings a hammer in a hard hat over Build, and cheers while her
 * cloud rains the release down over Roll out. On a narrow screen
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
      // The walk runs while the cards move up the screen: from where they first show (85% down
      // the screen, or wherever they sit at the top of the page if that's higher) to 20% down,
      // so all three steps happen while they're in view, on a short screen or a tall one. At
      // least 80px of scrolling per card, so a step is never skipped in one flick.
      const h = window.innerHeight;
      const pageTop = box.top + window.scrollY;
      const from = Math.min(h * 0.85, pageTop);
      const span = Math.max(steps.length * 80, from - h * 0.2);
      const progress = (from - box.top) / span;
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
        {/* A point at the bottom of the strip, over the step's card. She sits there, her body still as the pose changes. */}
        <div className="pixel-glide absolute bottom-0" style={{ left: `${((at + 0.5) / steps.length) * 100}%`, transitionProperty: "left" }}>
          <PixelMascot pose={steps[at].pose} className="absolute w-auto max-w-none" style={{ height: poseHeight(steps[at].pose), ...anchorStyle(steps[at].pose) }} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {steps.map((step, i) => (
          <article key={step.title} className={cn("forge-card relative border bg-card p-5", i === at && "forge-hot")}>
            <div className="flex items-center justify-between"><IconTile icon={step.icon} /><span className="font-mono text-xs text-muted-foreground">0{i + 1}</span></div>
            <PixelMascot pose={step.pose} className="absolute top-3 right-12 w-auto sm:hidden" style={{ height: poseHeight(step.pose) }} />
            <h3 className="mt-5 font-medium">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

const jails: { icon: LucideIcon; name: string; ip: string; role: string }[] = [
  { icon: Globe, name: "web", ip: "10.0.1.2", role: "Answers on your public URL" },
  { icon: Workflow, name: "worker", ip: "10.0.1.3", role: "Runs in the background" },
  { icon: Database, name: "database", ip: "10.0.1.4", role: "Keeps its data on a volume" },
];

function usePrefersReducedMotion() {
  const [reduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return reduced;
}

/** A seeded random number generator, so the bedrock's crystals sit in the same places on every visit. */
function seededRandom(seed: number) {
  let v = seed;
  return () => {
    v = (v * 16807) % 2147483647;
    return v / 2147483647;
  };
}

// The bedrock under the chambers: 240 by 16 art pixels of dark stone with veins of crystal in
// violet and turquoise, the volume's data. Drawn wide and cropped at the sides like the horizon.
const BEDROCK_W = 240;
const BEDROCK_H = 16;
const BEDROCK = (() => {
  const rand = seededRandom(41);
  const out: { x: number; y: number; w: number; fill: string }[] = [];
  for (let i = 0; i < 160; i++) out.push({ x: Math.floor(rand() * BEDROCK_W), y: Math.floor(rand() * BEDROCK_H), w: 1 + Math.floor(rand() * 3), fill: rand() < 0.5 ? "#2a1512" : "#1a0c0a" });
  // Crystals: small pixel diamonds, denser toward the right, under the database.
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(Math.pow(rand(), 0.55) * (BEDROCK_W - 6)) + 2;
    const y = 3 + Math.floor(rand() * (BEDROCK_H - 6));
    const [edge, face] = rand() < 0.55 ? ["#7a62d6", "#c4b5ff"] : ["#2fa89a", "#8ff0e2"];
    out.push({ x: x + 1, y: y - 1, w: 1, fill: face }, { x, y, w: 3, fill: edge }, { x: x + 1, y, w: 1, fill: face }, { x: x + 1, y: y + 1, w: 1, fill: edge });
  }
  return out;
})();

/**
 * FreeBSD underneath, as a cross-section of the ground under the horizon: each service is a
 * house in its own chamber carved into the rock (a jail), with its own address; a glowing
 * turquoise vein joins the chambers (the private network) with data running along it; and under
 * the database, its volume's data lies as crystals in the bedrock (ZFS). The lit chamber moves
 * from one service to the next while on screen, and the mascot peeks over its roof; with reduced
 * motion the database stays lit and nothing runs along the vein. A legend explains the drawing.
 */
function FreeBsdCore() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [hot, setHot] = useState(2);
  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;
    let visible = false;
    let timer = 0;
    const sync = () => {
      window.clearInterval(timer);
      timer = 0;
      if (visible && !document.hidden) timer = window.setInterval(() => setHot((h) => (h + 1) % jails.length), 2600);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [reduced]);
  return (
    <div ref={ref} className="min-w-0">
      <div className="core-rock relative border border-[oklch(0.8_0.13_45/14%)] px-4 pt-5 pb-0 sm:px-8 sm:pt-8" role="img" aria-label="Three services, web, worker and database, each in its own jail with its own address, joined by one private network. The database keeps its data on a ZFS volume.">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] sm:tracking-[0.2em]" aria-hidden>
          <span className="whitespace-nowrap text-[var(--ember)]">Cross-section</span>
          <span className="whitespace-nowrap text-muted-foreground">3 jails · 1 volume</span>
        </div>
        {/* The chambers, each with its shaft down to the vein. */}
        <div className="relative mt-5 grid gap-4 pl-6 sm:mt-6 sm:grid-cols-3 sm:gap-6 sm:pl-0" aria-hidden>
          {jails.map((jail, i) => (
            <div key={jail.name} className="relative min-w-0">
              <div className={cn("core-chamber relative flex items-end gap-4 px-4 pt-4 pb-3 sm:flex-col sm:items-center sm:px-3 sm:pt-5 sm:text-center", i === hot && "core-chamber-hot")}>
                <PeekingHouse up={i === hot} className="w-auto shrink-0" style={{ height: 33 * 2 }} />
                <div className="min-w-0 sm:mt-1">
                  <div className="flex items-center gap-2 sm:justify-center">
                    <jail.icon className="size-3.5 shrink-0 text-[var(--ember-hot)]" />
                    <span className="font-mono text-sm font-medium text-foreground">{jail.name}</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-brand-turquoise">{jail.ip}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{jail.role}</p>
                </div>
              </div>
              {/* Shaft from the chamber down to the vein: left of the chamber on a phone, under it from sm up. */}
              <span className="core-shaft absolute top-1/2 -left-6 h-[9px] w-6 -translate-y-1/2 sm:top-full sm:left-1/2 sm:h-6 sm:w-[9px] sm:-translate-x-1/2 sm:translate-y-0" />
              {jail.name === "database" && <span className="core-drip absolute left-1/2 hidden w-[9px] -translate-x-1/2 sm:block" />}
            </div>
          ))}
          {/* The vein: down the left on a phone, across under the chambers from sm up. */}
          <div className="core-vein absolute top-0 bottom-0 left-0 w-[9px] sm:top-auto sm:-bottom-[33px] sm:left-[calc(16.67%-4.5px)] sm:right-[calc(16.67%-4.5px)] sm:h-[9px] sm:w-auto">
            {!reduced && [0, 1, 2].map((k) => <span key={k} className="core-packet" style={{ animationDelay: `${k * -1.4}s` }} />)}
          </div>
        </div>
        <div className="core-netlabel mt-4 flex justify-between gap-3 font-mono text-[11px] text-brand-turquoise sm:mt-12" aria-hidden>
          <span>private network</span>
          <span className="text-muted-foreground">10.0.1.0/24</span>
        </div>
        {/* The database's shaft down into the bedrock, where its volume's data lies as crystals. */}
        <div className="relative mt-3 -mx-4 sm:-mx-8" aria-hidden>
          <div className="relative h-[clamp(56px,5.5vw,84px)] overflow-hidden border-t border-[oklch(0.8_0.13_45/14%)] bg-[#120807]">
            <svg viewBox={`0 0 ${BEDROCK_W} ${BEDROCK_H}`} preserveAspectRatio="xMaxYMid slice" className="absolute inset-0 size-full" shapeRendering="crispEdges">
              {BEDROCK.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />)}
            </svg>
            <span className="absolute bottom-2 left-3 bg-[#120807] px-1.5 py-0.5 font-mono text-[11px] text-[#c4b5ff] sm:left-7">ZFS · pgdata · encrypted</span>
          </div>
        </div>
      </div>
      {/* The legend, like a map's. */}
      <dl className="mt-7 grid gap-6 sm:grid-cols-3">
        <div>
          <dt className="flex items-center gap-2.5 font-medium"><span className="core-key-chamber size-3 shrink-0" aria-hidden />Jails</dt>
          <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">Every service runs alone in its own jail, with its own files, users and address. One app can't trip over another.</dd>
        </div>
        <div>
          <dt className="flex items-center gap-2.5 font-medium"><span className="size-3 shrink-0 bg-brand-turquoise" aria-hidden />Private networks</dt>
          <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">Services reach each other by name on their own network. A database never has to face the internet.</dd>
        </div>
        <div>
          <dt className="flex items-center gap-2.5 font-medium"><span className="size-3 shrink-0 bg-[#7a62d6]" aria-hidden />ZFS volumes</dt>
          <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">Data is encrypted at rest, snapshotted on your schedule, and outlives deploys, restarts and the service itself.</dd>
        </div>
      </dl>
    </div>
  );
}

const agentClients = ["ChatGPT", "Claude", "Cursor", "Gemini", "Grok", "Any local MCP client"];

/** The MCP address with a copy button. Without clipboard access the address stays selectable. */
function McpEndpoint() {
  const url = mcpURL();
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-8 flex min-w-0 items-center gap-2 border bg-card py-1.5 pr-1.5 pl-3">
      <span className="select-none font-mono text-xs text-brand-turquoise" aria-hidden>MCP</span>
      <code className="min-w-0 flex-1 truncate font-mono text-sm select-all" title={url}>{url}</code>
      <Button type="button" variant="outline" size="sm" className="h-7 shrink-0" aria-label={copied ? "Copied" : "Copy MCP address"} onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the text stays selectable */ }
      }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy"}</Button>
    </div>
  );
}

// One agent session, with made-up names: what it ran through the MCP server, then its reply.
const agentRun: { command: string; result: string }[] = [
  { command: "services deploy hello", result: "deployment started" },
  { command: "deployments get dpl_7k2", result: "succeeded · v12" },
  { command: "services probe hello", result: "200 OK · 42 ms" },
];

/**
 * A chat with an agent that deploys a service. Once it scrolls into view the commands run one
 * by one, then the reply arrives. With reduced motion it shows the finished chat. The composer
 * is real: a message gets a short demo tool call and a reply that points to the hosted MCP
 * server.
 */
function AgentTools({ runs, shown }: { runs: { command: string; result: string }[]; shown: number }) {
  return (
    <div className={cn("border bg-background transition-opacity duration-300", shown < 1 && "opacity-0")}>
      <div className="flex items-center gap-2 border-b px-3 py-1.5 text-xs text-muted-foreground">
        <Plug className="size-3" />
        <span>angelbase</span>
        <span className="ml-auto font-mono">{Math.min(Math.max(shown, 0), runs.length)}/{runs.length}</span>
      </div>
      <ul className="space-y-1.5 px-3 py-2.5">
        {runs.map((run, i) => {
          const started = shown > i;
          const finished = shown > i + 1;
          return (
            <li key={run.command} className={cn("flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs transition-opacity duration-300", !started && "opacity-0")}>
              {finished ? <Check className="size-3.5 shrink-0 text-primary" /> : <LoaderCircle className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
              <span className="font-medium">{run.command}</span>
              <span className={cn("text-muted-foreground transition-opacity duration-300", !finished && "opacity-0")}>{run.result}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The `{mcp}` token in a demo reply, as a link to the setup guide. */
function DemoReplyText({ text, url }: { text: string; url: string }) {
  const parts = text.split("{mcp}");
  return (
    <p className="text-sm leading-relaxed">
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && <a href="/docs/mcp/" className="font-mono text-primary underline decoration-primary/40 underline-offset-2">{url}</a>}
        </span>
      ))}
    </p>
  );
}

function McpDemoOffer({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <a href="/docs/mcp/" className="font-medium hover:underline">Set up MCP</a>
      <span className="text-muted-foreground" aria-hidden>·</span>
      <button type="button" className="font-medium hover:underline" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address in the reply stays selectable */ }
      }}>{copied ? "Copied" : "Copy MCP URL"}</button>
    </p>
  );
}

type DemoTurn = { id: number; text: string; reply: ReturnType<typeof mcpDemoReply>; phase: "thinking" | "done" };

function AgentSession() {
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef(0);
  const thinkTimer = useRef(0);
  const nextId = useRef(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = usePrefersReducedMotion();
  const url = mcpURL();
  // 0: only the request. 1 to agentRun.length: that many commands have started. Then the reply.
  const done = agentRun.length + 1;
  const [step, setStep] = useState(0);
  const [turns, setTurns] = useState<DemoTurn[]>([]);
  const [draft, setDraft] = useState("");
  const chatting = turns.length > 0;
  const shown = reduced || chatting ? done : step;
  const pending = turns.some((t) => t.phase === "thinking");
  const last = turns.at(-1);
  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || timerRef.current) return;
      io.disconnect();
      let at = 0;
      timerRef.current = window.setInterval(() => {
        at++;
        setStep(at);
        if (at >= done) {
          window.clearInterval(timerRef.current);
          timerRef.current = 0;
        }
      }, 900);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearInterval(timerRef.current);
      timerRef.current = 0;
    };
  }, [reduced, done]);
  useEffect(() => () => window.clearTimeout(thinkTimer.current), []);
  useEffect(() => {
    const list = listRef.current;
    if (!list || !chatting) return;
    list.scrollTo({ top: list.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  }, [turns, chatting, reduced]);
  function freezeIntro() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = 0;
    }
    setStep(done);
  }
  function reset() {
    window.clearTimeout(thinkTimer.current);
    thinkTimer.current = 0;
    freezeIntro();
    setTurns([]);
    setDraft("");
    inputRef.current?.focus();
  }
  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim().slice(0, MCP_DEMO_MAX_INPUT);
    if (!text || pending) return;
    freezeIntro();
    const id = nextId.current++;
    const reply = mcpDemoReply(text, turns.length);
    const turn: DemoTurn = { id, text, reply, phase: reduced ? "done" : "thinking" };
    setTurns((list) => [...list, turn]);
    setDraft("");
    if (reduced) return;
    thinkTimer.current = window.setTimeout(() => {
      setTurns((list) => list.map((item) => item.id === id ? { ...item, phase: "done" } : item));
    }, MCP_DEMO_THINK_MS);
  }
  return (
    <div ref={ref} className="min-w-0 border bg-card shadow-sm" role="region" aria-label="A demo chat with an agent">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-3">
          <span className="text-xs text-muted-foreground">Deploy hello</span>
          {chatting && <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={reset}>Reset</button>}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground"><span className="size-1.5 bg-emerald-500" />angelbase · production · Read + Write</span>
      </div>
      <div ref={listRef} className="max-h-96 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <div className="flex justify-end">
          <p className="max-w-[80%] border border-primary/25 bg-primary/10 px-3.5 py-2 text-sm">Deploy hello and check it's up.</p>
        </div>
        <div className="flex gap-3">
          <span className="flex size-7 shrink-0 items-center justify-center bg-primary/10 text-primary"><Sparkles className="size-3.5" /></span>
          <div className="min-w-0 flex-1 space-y-3">
            <AgentTools runs={agentRun} shown={shown} />
            <p className={cn("text-sm leading-relaxed transition-all duration-500", shown < done ? "translate-y-1 opacity-0" : "opacity-100")}>
              Done. <span className="font-mono text-primary">hello</span> is live on release v12 and answers at <span className="text-primary underline decoration-primary/40 underline-offset-2">hello.example.app</span>.
            </p>
          </div>
        </div>
        {turns.map((turn) => {
          const toolShown = turn.phase === "done" ? 2 : 1;
          return (
            <div key={turn.id} className="space-y-5">
              <div className="flex justify-end">
                <p className="max-w-[80%] border border-primary/25 bg-primary/10 px-3.5 py-2 text-sm break-words whitespace-pre-wrap">{turn.text}</p>
              </div>
              <div className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center bg-primary/10 text-primary"><Sparkles className="size-3.5" /></span>
                <div className="min-w-0 flex-1 space-y-3">
                  <AgentTools runs={[turn.reply.tool]} shown={toolShown} />
                  {turn.phase === "done" && (
                    <div className={cn(!reduced && "transition-all duration-500")}>
                      <DemoReplyText text={turn.reply.text} url={url} />
                      <McpDemoOffer url={url} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div className="sr-only" aria-live="polite">
          {pending ? "Checking…" : last?.phase === "done" ? last.reply.text.replaceAll("{mcp}", url) : ""}
        </div>
      </div>
      <form className="flex items-center gap-2 border-t p-3" onSubmit={send}>
        <input
          ref={inputRef}
          type="text"
          value={draft}
          maxLength={MCP_DEMO_MAX_INPUT}
          autoComplete="off"
          enterKeyHint="send"
          // Read-only, not disabled, while the agent replies: a disabled input loses focus.
          readOnly={pending}
          aria-busy={pending}
          aria-label="Ask your agent"
          placeholder="Ask your agent…"
          className="min-w-0 flex-1 border bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground read-only:opacity-60"
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" disabled={pending || draft.trim() === ""} aria-label="Send" className="flex size-9 shrink-0 items-center justify-center bg-primary text-primary-foreground disabled:opacity-60">
          <ArrowUp className="size-4" />
        </button>
      </form>
    </div>
  );
}

function AgentAccess() {
  return (
    <div ref={(el) => reveal(el)} className="min-w-0">
      <AgentSession />
      <article className="relative mt-4 flex items-start gap-4 border bg-card p-5">
        <IconTile icon={ShieldCheck} />
        <div className="min-w-0">
          <h3 className="font-medium">You choose what it can reach</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Sign in with OAuth, choose its namespaces and access, and revoke it any time. Or use an API key.</p>
        </div>
      </article>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Works with">
        {agentClients.map((client) => <li key={client} className="border px-2 py-1 font-mono text-xs text-muted-foreground">{client}</li>)}
      </ul>
    </div>
  );
}



/** The x1 cell from the server-rendered #sizes table, or the cheapest tier if x1 is missing. */
export type LandingTier = { name: string; creditsPerHour: number };

export function readLandingX1Tier(): LandingTier | undefined {
  if (typeof document === "undefined") return undefined;
  const rows = Array.from(document.querySelectorAll<HTMLElement>("#sizes [data-tier-name][data-per-hour]"));
  const tiers = rows.flatMap((row) => {
    const name = row.dataset.tierName?.trim();
    const creditsPerHour = Number(row.dataset.perHour);
    return name && Number.isFinite(creditsPerHour) ? [{ name, creditsPerHour }] : [];
  });
  return tiers.find((t) => t.name === "x1") ?? [...tiers].sort((a, b) => a.creditsPerHour - b.creditsPerHour)[0];
}

type DemoPhase = "sleeping" | "waking" | "ready";
// The real service sleeps after 5 minutes without traffic. The demo plays one minute per second.
const ONDEMAND_IDLE_MIN = 5;
// An illustrative day: six hours awake out of 24, a quarter of an always-on service.
const awakeHours = new Set([8, 9, 13, 14, 19, 20]);

function OnDemandDemo({ tier }: { tier?: LandingTier }) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<DemoPhase>("sleeping");
  const [idle, setIdle] = useState(0);
  const [requests, setRequests] = useState(0);
  const [packets, setPackets] = useState<number[]>([]);
  const nextPacket = useRef(0);

  useEffect(() => {
    if (phase !== "waking") return;
    const t = window.setTimeout(() => { setPhase("ready"); setIdle(0); }, 1100);
    return () => window.clearTimeout(t);
  }, [phase]);
  useEffect(() => {
    if (phase !== "ready") return;
    if (idle >= ONDEMAND_IDLE_MIN) { setPhase("sleeping"); return; }
    const t = window.setTimeout(() => setIdle((n) => n + 1), 1000);
    return () => window.clearTimeout(t);
  }, [phase, idle]);

  const send = () => {
    setRequests((n) => n + 1);
    const id = ++nextPacket.current;
    setPackets((list) => [...list.slice(-19), id]);
    window.setTimeout(() => setPackets((list) => list.filter((p) => p !== id)), 750);
    if (phase === "sleeping") setPhase("waking");
    else if (phase === "ready") setIdle(0);
  };
  const awake = phase === "ready";
  const waking = phase === "waking";
  const left = ONDEMAND_IDLE_MIN - idle;
  const mascot: Pose = awake ? "plain" : "sleep";
  return (
    <div className="min-w-0 border bg-card shadow-sm" role="region" aria-label="A demo of an On-demand service">
      <style>{`@keyframes od-packet{0%{left:-0.5rem;opacity:1}92%{opacity:1}100%{left:100%;opacity:0}}@keyframes od-packet-y{0%{top:-0.5rem;opacity:1}92%{opacity:1}100%{top:100%;opacity:0}}@keyframes od-ring{0%,100%{opacity:.25}50%{opacity:1}}`}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <span className="text-xs text-muted-foreground">Try it: wake a sleeping service</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground"><span className={cn("size-1.5", awake ? "bg-emerald-500 live" : waking ? "bg-primary live" : "bg-muted-foreground/50")} />{awake ? "Awake" : waking ? "Waking" : "Sleeping"}</span>
      </div>
      <div className="grid items-stretch gap-4 p-4 sm:p-6 md:grid-cols-[1fr_minmax(3rem,5rem)_1fr] md:gap-0">
        <div className="flex min-w-0 flex-col justify-between border bg-background p-4">
          <div>
            <p className="text-xs text-muted-foreground">Incoming request</p>
            <p className="mt-2 font-mono text-sm break-all">GET https://hello.angelbase.app</p>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button type="button" size="sm" onClick={send}>Send request</Button>
            <span className="inline-flex items-center font-mono text-xs leading-none text-muted-foreground" aria-live="polite">
              {requests === 0 ? "Waiting" : waking ? "Held, not dropped" : <><span className="text-emerald-600 dark:text-emerald-400">200 OK</span></>}
            </span>
          </div>
        </div>
        <div className="relative flex min-h-6 items-center justify-center overflow-hidden md:min-h-0" aria-hidden>
          <div className={cn("absolute inset-y-0 left-1/2 w-0 border-l-2 border-dashed md:inset-x-0 md:inset-y-auto md:top-1/2 md:left-0 md:h-0 md:w-full md:border-t-2 md:border-l-0", awake ? "border-emerald-500/60" : waking ? "border-primary/70" : "border-border")} />
          {!reduced && packets.map((id) => (
            <span key={id} className="contents">
              <span className="absolute top-1/2 hidden size-2 -translate-y-1/2 bg-primary md:block" style={{ animation: "od-packet 700ms ease-in forwards" }} />
              <span className="absolute left-1/2 size-2 -translate-x-1/2 bg-primary md:hidden" style={{ animation: "od-packet-y 700ms ease-in forwards" }} />
            </span>
          ))}
        </div>
        <div className={cn("relative min-w-0 border-2 p-4 transition-colors duration-500", awake ? "border-emerald-500/70 bg-background" : waking ? "border-primary bg-primary/5" : "border-dashed bg-muted/30 opacity-90")}>
          {waking && <span className="pointer-events-none absolute -inset-1 border border-primary" style={{ animation: reduced ? undefined : "od-ring 900ms ease-in-out infinite" }} aria-hidden />}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Service cell</p>
              <p className="mt-2 font-mono text-sm">hello · {tier?.name ?? "x1"}</p>
            </div>
            <div className="flex h-12 w-16 shrink-0 items-end justify-end" aria-hidden>
              <PixelMascot pose={mascot} hop={awake} className="w-auto" style={{ height: `${poseHeight(mascot, awake) * 3}px`, maxHeight: "3rem", opacity: awake ? 1 : 0.8 }} />
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">Running</dt><dd className="mt-1 h-5 font-mono tabular-nums">{awake ? "1 cell" : waking ? "Starting…" : "0 cells"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Compute</dt><dd className="mt-1 h-5 font-mono whitespace-nowrap">{awake ? (tier ? `$${formatCreditsTrimmed(tier.creditsPerHour)}/hr` : "—") : waking ? "Starting" : "$0/hr · paused"}</dd></div>
          </dl>
          <div className="mt-4 flex h-8 items-center border-t pt-3">
            <span className="font-mono text-xs text-muted-foreground" aria-live="off">{awake ? `Sleeps in ${left} min` : waking ? "Starting cell…" : "Sleeps after 5 min idle"}</span>
          </div>
        </div>
      </div>
      <div className="border-t px-4 py-4 sm:px-6">
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>A typical day</span><span className="font-mono">6 of 24 hours awake</span></div>
        <div className="mt-2 grid grid-cols-24 gap-0.5" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }} role="img" aria-label="Awake for 6 of 24 hours">
          {Array.from({ length: 24 }, (_, h) => <span key={h} className={cn("h-3", awakeHours.has(h) ? "bg-emerald-500" : "bg-muted")} />)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">You pay only for the green hours. Gray hours cost nothing.</p>
      </div>
    </div>
  );
}

function OnDemandSection({ tier }: { tier?: LandingTier }) {
  return (
    <section id="ondemand" className="relative isolate scroll-mt-14">
      <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:items-start">
          <div className="min-w-0">
            <SectionHeading eyebrow="On-demand" title="Pay only while it's awake.">An On-demand web service goes to sleep after 5 minutes without traffic, and wakes on the next request.</SectionHeading>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li className="flex gap-3"><Moon className="mt-0.5 size-4 shrink-0 text-primary" />Sleeps when inactive, so you don't pay for idle compute.</li>
              <li className="flex gap-3"><Activity className="mt-0.5 size-4 shrink-0 text-primary" />Wakes automatically on incoming HTTP traffic.</li>
              <li className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-primary" />Pay only for the time the cell is awake.</li>
            </ul>
            <a href="/docs/services/scaling/" className="mt-6 inline-flex items-center gap-2 text-sm font-medium hover:underline">Read about On-demand <ArrowRight className="size-4" /></a>
          </div>
          <div ref={(el) => reveal(el)} className="min-w-0"><OnDemandDemo tier={tier} /></div>
        </div>
      </div>
    </section>
  );
}

// The Cloudflare Workers section's sample wrangler.jsonc, line by line. A line with a binding names
// it, so hovering that binding's badge lights the line up.
const wranglerLines: { text: string; binding?: string }[] = [
  { text: "{" },
  { text: '  "name": "shop",' },
  { text: '  "main": "src/index.ts",' },
  { text: '  "compatibility_date": "2026-12-01",' },
  { text: '  "kv_namespaces": [{ "binding": "CACHE", "id": "cache" }],', binding: "KV" },
  { text: '  "d1_databases": [{ "binding": "DB", "database_name": "shop" }],', binding: "D1" },
  { text: '  "r2_buckets": [{ "binding": "FILES", "bucket_name": "files" }],', binding: "R2" },
  { text: '  "durable_objects": { "bindings": [{ "name": "CARTS", "class_name": "Cart" }] },', binding: "Durable Objects" },
  { text: '  "triggers": { "crons": ["0 * * * *"] },', binding: "Cron triggers" },
  { text: '  "assets": { "directory": "public" }', binding: "Static assets" },
  { text: "}" },
];
const workerBindings = ["KV", "D1", "R2", "Durable Objects", "Queues", "Workflows", "Cron triggers", "Static assets", "Rate limits", "Secrets Store"];

/** A wrangler project's config in a card like the routes card, with the bindings that work on
    angelbase as badges under it. Hovering or focusing a badge lights up its line in the config. */
function WranglerCard() {
  const [lit, setLit] = useState<string | null>(null);
  return (
    <div ref={(el) => reveal(el)} className="min-w-0 border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center bg-primary/10 text-primary"><FileCode className="size-3.5" /></span>
          <span className="truncate font-mono text-sm font-medium">wrangler.jsonc</span>
        </span>
        <span className="flex flex-wrap gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 border border-primary/20 bg-primary/5 px-2 py-1 text-primary">workerd</span>
          <span className="inline-flex items-center gap-1.5 border px-2 py-1 text-muted-foreground">TypeScript</span>
        </span>
      </div>
      <pre className="overflow-x-auto bg-background py-3 font-mono text-[13px] leading-6" aria-label="An example wrangler.jsonc with KV, D1, R2, Durable Objects, a cron trigger and static assets">
        {wranglerLines.map((line, i) => (
          <div key={i} className={cn("flex border-l-2 border-transparent pr-4 transition-colors", line.binding && lit === line.binding && "border-primary bg-primary/10")}>
            <span className="w-10 shrink-0 pr-3 text-right text-muted-foreground/60 select-none" aria-hidden>{i + 1}</span>
            <span className="whitespace-pre">{line.text}</span>
          </div>
        ))}
      </pre>
      <div className="border-t px-4 py-4 sm:px-5">
        <p className="text-xs text-muted-foreground">Bindings that run inside your service</p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {workerBindings.map((b) => {
            const inConfig = wranglerLines.some((l) => l.binding === b);
            return (
              <li key={b}>
                <span
                  tabIndex={inConfig ? 0 : undefined}
                  onMouseEnter={() => inConfig && setLit(b)}
                  onMouseLeave={() => setLit(null)}
                  onFocus={() => inConfig && setLit(b)}
                  onBlur={() => setLit(null)}
                  className={cn(
                    "inline-flex items-center gap-1.5 border px-2 py-1 text-xs outline-none transition-colors",
                    lit === b ? "border-primary/40 bg-primary/10 text-primary" : "border-primary/20 bg-primary/5 text-primary",
                    inConfig && "cursor-default focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  <Check className="size-3" aria-hidden />{b}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function WorkersSection() {
  return (
    <section id="workers" className="relative isolate scroll-mt-14">
      <SkyPuffs items={[{ x: "91%", y: "78%", s: 5, kind: 1, delay: -6 }]} />
      <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:items-start">
          <div className="min-w-0">
            <SectionHeading eyebrow="Cloudflare Workers" title="Bring your Workers.">Deploy a Cloudflare Workers project on workerd, Cloudflare's open-source Workers runtime, straight from its wrangler.json or wrangler.jsonc.</SectionHeading>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <li className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-primary" />A project made with npm create cloudflare deploys as it is, TypeScript included.</li>
              <li className="flex gap-3"><Database className="mt-0.5 size-4 shrink-0 text-primary" />KV, D1, R2 and Durable Objects run inside your service, with their data kept on your volume.</li>
              <li className="flex gap-3"><Moon className="mt-0.5 size-4 shrink-0 text-primary" />Make it On-demand, and it sleeps when idle like any web service.</li>
            </ul>
            <a href="/docs/runtimes/workerd/" className="mt-6 inline-flex items-center gap-2 text-sm font-medium hover:underline">Read about workerd <ArrowRight className="size-4" /></a>
          </div>
          <WranglerCard />
        </div>
      </div>
    </section>
  );
}

export function LandingLead({ x1 }: { x1?: LandingTier } = {}) {
  return (
    <>
      <section id="features" className="relative isolate scroll-mt-14">
        <SkyPuffs items={[{ x: "1%", y: "3%", s: 6 }, { x: "82%", y: "4%", s: 6, kind: 1, delay: -8 }, { x: "58%", y: "84%", s: 5, delay: -20 }]} />
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <SectionHeading eyebrow="One platform" title="Build the whole application.">The web service is just the beginning. Connect the rest without leaving your project.</SectionHeading>
          <div className="mt-8 grid border bg-card sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => <article key={feature.title} className="group relative border-b border-r p-6"><PixelMascot pose={feature.pose} hop className="absolute top-3 right-5 w-auto" style={{ height: poseHeight(feature.pose, true) }} /><IconTile icon={feature.icon} /><h3 className="mt-5 font-medium">{feature.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p></article>)}
          </div>
        </div>
      </section>
      <OnDemandSection tier={x1} />
      <section id="mcp" className="relative isolate scroll-mt-14">
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
            <div className="min-w-0">
              <SectionHeading eyebrow="AI agents & MCP" title="Let your agent run the deploy.">Point any MCP client at angelbase. It works with local tools, and with cloud agents on ChatGPT, Claude, Cursor, Gemini, Grok and more.</SectionHeading>
              <McpEndpoint />
              <a href="/docs/mcp/" className="mt-6 inline-flex items-center gap-2 text-sm font-medium hover:underline">Set up MCP <ArrowRight className="size-4" /></a>
            </div>
            <AgentAccess />
          </div>
        </div>
      </section>
      <section id="monitoring" className="relative isolate scroll-mt-14">
        <SkyPuffs items={[{ x: "86%", y: "6%", s: 6, delay: -4 }, { x: "1%", y: "44%", s: 5, kind: 1, delay: -14 }]} />
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
            <SectionHeading eyebrow="Logs & Monitoring" title="See what your services are doing.">Ready from the first deploy, with nothing to install or set up.</SectionHeading>
            <div className="grid gap-6 sm:grid-cols-2">
              {monitoringPoints.map((point) => <div key={point.title}><IconTile icon={point.icon} /><h3 className="mt-4 font-medium">{point.title}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{point.body}</p></div>)}
            </div>
          </div>
          <div ref={(el) => reveal(el)}><LiveMonitoring /></div>
        </div>
      </section>
      <section id="domains" className="scroll-mt-14">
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
      <section id="deploy" className="relative isolate scroll-mt-14">
        <SkyPuffs items={[{ x: "88%", y: "10%", s: 5, delay: -10 }]} />
        <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[1fr_2fr]">
            <SectionHeading eyebrow="The deployment flow" title="From commit to serving traffic.">Keep your workflow. We handle the build and rollout.</SectionHeading>
            <DeployFlow />
          </div>
        </div>
      </section>
      <WorkersSection />
    </>
  );
}

/** The horizon at the foot of the heaven zone, after the server-rendered runtimes and sizes. */
export function LandingHorizon() {
  return <Horizon />;
}

/** The underworld: one screen, FreeBSD underneath, down to the lava. */
export function LandingRest() {
  return (
    <section id="freebsd" className="relative flex min-h-[calc(100svh-3.5rem)] scroll-mt-14 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 pt-12 pb-8 sm:pt-14">
        <div ref={(el) => reveal(el)} className="flex flex-col items-center text-center">
          <div className="core-emblem relative">
            <img src={freebsdLogoOnDark} alt="FreeBSD" className="relative h-10 w-auto sm:h-11" />
          </div>
          <p className="eyebrow mt-6 flex items-center gap-2 text-sm font-medium"><PixelPuff className="h-1.5 w-auto shrink-0 opacity-70" />FreeBSD underneath</p>
          <h2 className="mt-3 max-w-4xl text-4xl font-medium tracking-tight sm:text-5xl">Built on FreeBSD, kept apart by design.</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">Under every service is a jail, a private network and a ZFS volume: proven FreeBSD building blocks, put together for you. <a href="https://www.freebsd.org/" className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-foreground hover:underline">Meet FreeBSD <ArrowRight className="size-3.5" /></a></p>
        </div>
        <div ref={(el) => reveal(el, 120)} className="mt-9">
          <FreeBsdCore />
        </div>
      </div>
      <LavaFloor />
    </section>
  );
}

export function LandingClose() {
  return (
    <>
      {/* As tall as the screen, like the hero, and heaven again: the underworld's red fades into the
          sky at the top (AscendSeam), and the sky runs down to the clouds at the bottom of the page. */}
      <section id="ascend" className="ascend-sky hop-on-link relative isolate flex min-h-[calc(100svh-3.5rem)] scroll-mt-[3.5rem] flex-col overflow-hidden">
        <AscendSeam />
        <AscendPillars />
        <div className="flex flex-1 items-center">
          <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-5 px-6 pt-8 pb-[clamp(150px,13vw,300px)] text-center sm:pt-10">
            <AscendBeam />
            <div className="flex min-w-0 flex-col items-center">
              <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-primary dark:text-brand-turquoise"><PixelPuff className="h-1.5 w-auto shrink-0" />Deployed. Rising.</p>
              <h2 className="mt-3 text-4xl font-medium tracking-tight sm:text-5xl">Your next project starts here.</h2>
              <p className="mt-4 max-w-md text-muted-foreground">Bring a repository, a source file, or a database to run.</p>
              <a href="/app/login#signup" className="ascend-cta pixel-corners mt-8 inline-flex h-11 items-center gap-3 bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/85">Start building <ArrowRight className="size-4" /></a>
            </div>
          </div>
        </div>
        <CloudSeaBand className="absolute inset-x-0 bottom-0 h-[clamp(150px,15vw,340px)] w-full" />
      </section>
      {/* As tall as the old footer, so the page scrolls the closing card fully under the header. */}
      <footer className="flex h-[5.25rem] items-center justify-center">
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 text-xs text-muted-foreground" aria-label="Footer">
          <a className="hover:text-foreground" href="/docs/">Docs</a>
          <a className="hover:text-foreground" href="/docs/mcp/">MCP</a>
          <a className="hover:text-foreground" href="/privacy">Privacy</a>
          <a className="hover:text-foreground" href="/tos">Terms</a>
        </nav>
      </footer>
    </>
  );
}
