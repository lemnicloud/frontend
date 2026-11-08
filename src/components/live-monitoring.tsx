import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { PixelMascot, PixelPuff } from "@/components/pixel-scene";
import { cn } from "@/lib/utils";

// The landing page's Logs & Monitoring illustration, running: logs stream in, the charts scroll
// and take a new point every two seconds, and every 30 seconds a deploy happens. Its build lines
// show up in the logs, a marker with its version lands on every chart, CPU rises during the
// build, memory dips as new cells start and network dips during the rollout, and the mascot rains
// on the marker for a moment. All of it is made up here, from a seeded random generator, and
// runs only while the section is on screen. With reduced motion it holds one moment, a deploy
// marker in view. The source chips and the search box filter the logs; hovering them pauses.

type Source = "Application" | "HTTP" | "Build";
type Log = { id: number; t: number; source: Source; text: string; level?: "warn" | "error"; deploy?: boolean };
type Marker = { at: number; version: number };
type Sim = {
  t: number; // seconds since the start
  points: number; // points pushed to every series so far
  series: number[][];
  markers: Marker[];
  logs: Log[];
  version: number;
  nextId: number;
  order: number;
};

const WINDOW = 24; // points shown per chart
const STEP = 2; // seconds per point
const CYCLE = 30; // seconds between deploys
const START = 12 * 3600 + 44 * 60; // 12:44:00
const SOURCES: Source[] = ["Application", "HTTP", "Build"];

const charts: { label: string; value: (p: number, sim: Sim) => string }[] = [
  { label: "CPU usage", value: (p) => `${Math.round(p * 0.6)}%` },
  { label: "Memory usage", value: (p) => `${Math.round(110 + p * 1.4)} MB` },
  { label: "Network in", value: (p) => `${Math.round(p * 11)} B/s` },
  { label: "Network out", value: (p) => `${Math.round(p * 9)} B/s` },
  { label: "Volume usage", value: (p) => `${Math.round(p * 1.8)} MB` },
  { label: "Disk read", value: (p) => `${Math.round(p * 3)} B/s` },
];

/** A small seeded random number generator, so the illustration looks the same on every visit. */
function generator(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function clock(t: number) {
  const s = START + t;
  return [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

const paths = ["/", "/api/orders", "/api/cart", "/api/products?page=2", "/healthz", "/assets/app.js", "/api/checkout", "/login"];
const methods = ["GET", "GET", "GET", "GET", "POST"];
const pick = <T,>(rng: () => number, xs: T[]) => xs[Math.floor(rng() * xs.length)];

function httpLine(rng: () => number): Pick<Log, "text" | "level"> {
  const path = pick(rng, paths);
  const method = path === "/api/checkout" || path === "/login" ? "POST" : pick(rng, methods);
  const roll = rng();
  const status = roll < 0.04 ? 500 : roll < 0.1 ? 404 : method === "POST" ? 201 : 200;
  const ms = Math.round(status === 500 ? 400 + rng() * 600 : 3 + rng() * 70);
  const size = Math.round(200 + rng() * 9000);
  return { text: `"${method} ${path} HTTP/2.0" ${status} ${size} ${ms}ms`, level: status === 500 ? "error" : undefined };
}

function appLine(rng: () => number, order: number): Pick<Log, "text" | "level"> {
  const roll = rng();
  if (roll < 0.2) return { text: `Slow query: orders took ${Math.round(600 + rng() * 500)}ms`, level: "warn" };
  if (roll < 0.6) return { text: `Payment confirmed for order ${order}` };
  if (roll < 0.8) return { text: `Cache warmed (${Math.round(200 + rng() * 300)} keys)` };
  return { text: `Sent receipt for order ${order - 1}` };
}

/** The deploy's own lines, by second into the cycle. */
function deployLine(phase: number, version: number): Pick<Log, "source" | "text"> | null {
  switch (phase) {
    case 0: return { source: "Build", text: `Build started for v${version} (main @ ${(0x1a2b3c4 * version).toString(16).slice(-7)})` };
    case 1: return { source: "Build", text: "Installing dependencies" };
    case 3: return { source: "Build", text: "Compiling 212 modules" };
    case 5: return { source: "Build", text: "Build finished in 16 s" };
    case 6: return { source: "Build", text: `Rolling out v${version} to 2 cells` };
    case 7: return { source: "Application", text: "Server listening on port 3000" };
    case 8: return { source: "Build", text: `v${version} ready` };
    default: return null;
  }
}

/** The next point of each series, a second-by-second story around deploys. */
function nextPoints(sim: Sim, rng: () => number, phase: number) {
  const last = sim.series.map((s) => s[s.length - 1]);
  const building = phase <= 5;
  const rolling = phase >= 6 && phase <= 9;
  const cpu = building ? 62 + rng() * 22 : 18 + rng() * 16 + (rng() < 0.1 ? 15 : 0);
  const mem = rolling ? 28 + rng() * 6 : last[1] + (64 - last[1]) * 0.35 + (rng() - 0.5) * 2;
  const burst = () => (rng() < 0.2 ? 50 + rng() * 35 : 14 + rng() * 12);
  const netIn = rolling ? 6 + rng() * 5 : burst();
  const netOut = rolling ? 5 + rng() * 5 : burst();
  const volume = Math.min(90, last[4] + (rng() < 0.35 ? 1 : 0));
  const disk = building ? 25 + rng() * 25 : rng() < 0.15 ? 15 + rng() * 20 : 5 + rng() * 3;
  return [cpu, mem, netIn, netOut, volume, disk].map((v) => Math.max(2, Math.min(98, v)));
}

/** One second later. Logs aren't added while paused (a reader is hovering them). */
function step(sim: Sim, rng: () => number, paused: boolean): Sim {
  const t = sim.t + 1;
  const phase = t % CYCLE;
  const next: Sim = { ...sim, t };
  if (phase === 0) next.version = sim.version + 1;
  if (t % STEP === 0) {
    const points = nextPoints(sim, rng, phase);
    next.series = sim.series.map((s, i) => [...s.slice(-(WINDOW - 1)), points[i]]);
    next.points = sim.points + 1;
    // A deploy marks the point it started at.
    if (phase === 0 || phase === 1) {
      if (!sim.markers.some((m) => m.version === next.version)) next.markers = [...sim.markers, { at: next.points - 1, version: next.version }];
    }
    next.markers = (next.markers ?? sim.markers).filter((m) => m.at > next.points - WINDOW - 1);
  }
  if (!paused) {
    const added: Log[] = [];
    const deploy = deployLine(phase, next.version);
    if (deploy) added.push({ id: next.nextId++, t, ...deploy, deploy: phase === 0 });
    if (rng() < (deploy ? 0.35 : 0.75)) {
      const app = rng() < 0.18;
      if (app) next.order = sim.order + 1;
      added.push({ id: next.nextId++, t, source: app ? "Application" : "HTTP", ...(app ? appLine(rng, next.order) : httpLine(rng)) });
    }
    if (added.length) next.logs = [...sim.logs, ...added].slice(-60);
  }
  return next;
}

/** The illustration's state after warming up long enough that a deploy marker sits mid-chart. */
function warmUp(rng: () => number) {
  let sim: Sim = {
    t: 0,
    points: WINDOW,
    series: [26, 62, 22, 20, 70, 6].map((base) => Array.from({ length: WINDOW }, () => base + (rng() - 0.5) * 8)),
    markers: [],
    logs: [],
    version: 12,
    nextId: 0,
    order: 8840,
  };
  for (let i = 0; i < CYCLE + WINDOW; i++) sim = step(sim, rng, false);
  return sim;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function LiveMonitoring() {
  const rng = useMemo(() => generator(20261107), []);
  const [sim, setSim] = useState(() => warmUp(rng));
  const [visible, setVisible] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [query, setQuery] = useState("");
  const reduced = usePrefersReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      if (e.isIntersecting) setDrawn(true);
    }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || reduced) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSim((s) => step(s, rng, pausedRef.current));
    }, 1000);
    return () => clearInterval(id);
  }, [visible, reduced, rng]);

  const needle = query.trim().toLowerCase();
  const shown = sim.logs.filter((l) => (!sources.length || sources.includes(l.source)) && (!needle || l.text.toLowerCase().includes(needle))).slice(-6);
  const phase = sim.t % CYCLE;
  const raining = !reduced && phase <= 6 && sim.markers.some((m) => m.version === sim.version);
  const first = sim.points - WINDOW; // global index of the leftmost point
  const xOf = (at: number) => ((at - first) / (WINDOW - 1)) * 100;
  const timeOf = (k: number) => clock((k - sim.points + 1) * STEP + sim.t - (sim.t % STEP));

  return (
    <div ref={box} className="mt-10 min-w-0 border bg-card shadow-sm" role="region" aria-label="An example of a service's logs and charts, with made-up data">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-xs">
        <span className="text-muted-foreground">Source</span>
        {SOURCES.map((source) => {
          const on = sources.includes(source);
          return (
            <button key={source} type="button" aria-pressed={on} onClick={() => setSources((s) => (on ? s.filter((x) => x !== source) : [...s, source]))} className={cn("border px-2 py-0.5 transition-colors", on ? "border-primary/40 bg-primary/10 text-primary" : "bg-muted/40 hover:bg-muted")}>
              {source}
            </button>
          );
        })}
        <label className="ml-1 hidden items-center gap-1.5 border px-2 py-0.5 text-muted-foreground focus-within:border-ring sm:inline-flex">
          <Search className="size-3 shrink-0" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search logs" aria-label="Search the example logs" className="w-28 bg-transparent text-foreground outline-none placeholder:text-muted-foreground" />
        </label>
        <span className="ml-auto inline-flex items-center gap-1.5 border px-2 py-0.5 text-muted-foreground">
          <span className={cn("size-1.5 bg-success", !reduced && !paused && "live")} aria-hidden />
          {paused ? "Paused" : "Live"}
        </span>
      </div>

      <div className="border-b px-4 py-3" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        <p className="mb-2 text-xs font-medium">Logs</p>
        <div className="grid h-[9.75rem] content-end gap-1 overflow-hidden font-mono text-[11px] leading-relaxed" aria-live="off">
          {shown.length ? shown.map((log) => (
            <p key={log.id} className={cn("log-in flex min-w-0 gap-3", log.level === "error" && "text-destructive", log.level === "warn" && "text-warning")}>
              <span className="shrink-0 text-muted-foreground">{clock(log.t)}</span>
              <span className="hidden w-20 shrink-0 text-primary sm:block">{log.source}</span>
              <span className="flex min-w-0 items-center gap-1.5 truncate">{log.deploy && <PixelPuff className="h-1.5 w-auto shrink-0 text-primary" />}<span className="truncate">{log.text}</span></span>
            </p>
          )) : <p className="text-muted-foreground">No lines match.</p>}
        </div>
      </div>

      <div className="grid gap-3 bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {charts.map((chart, i) => {
          const points = sim.series[i];
          const line = points.map((y, k) => `${(k / (WINDOW - 1)) * 100},${100 - y}`).join(" ");
          const markers = sim.markers.filter((m) => m.at >= first);
          return (
            <div key={chart.label} className="relative min-w-0 border bg-background p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-medium">{chart.label}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">{chart.value(points[points.length - 1], sim)}</span>
              </div>
              <div className="relative mt-3">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-20 w-full border-b">
                  {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
                  {markers.map((m) => <line key={m.version} x1={xOf(m.at)} x2={xOf(m.at)} y1="0" y2="100" stroke="var(--brand-turquoise)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />)}
                  <g className={cn(drawn && "chart-draw")}>
                    <polygon points={`0,100 ${line} 100,100`} fill="var(--primary)" opacity="0.14" />
                    <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                  </g>
                </svg>
                {markers.map((m) => (
                  <span key={m.version} className="absolute top-0 -translate-x-1/2 bg-background px-0.5 font-mono text-[9px] leading-none text-muted-foreground" style={{ left: `${xOf(m.at)}%` }}>v{m.version}</span>
                ))}
                {i === 0 && raining && markers.filter((m) => m.version === sim.version).map((m) => (
                  <PixelMascot key={m.version} pose="rain" className="absolute top-2 h-7 w-auto -translate-x-1/2" style={{ left: `${Math.min(xOf(m.at), 92)}%` }} />
                ))}
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                <span>{timeOf(first)}</span>
                <span>{timeOf(first + WINDOW / 2)}</span>
                <span>{timeOf(sim.points - 1)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
