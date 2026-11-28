import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, RefreshCw, Search } from "lucide-react";
import { PixelMiniMascot } from "@/components/pixel-scene";
import { cn } from "@/lib/utils";

// The landing page's Logs & monitoring illustration. It follows the console's dashboard: a filter
// bar, then Overview tiles, Traffic & logs and Resources rows. All of it is made up here, from a
// seeded random generator, and ticks only while the section is on screen and the tab is visible.
// Every so often a burst of traffic arrives with a few 502s: the request bars turn ember at the
// top, the error lines show up in the logs, CPU and network out jump, and the mascot panics
// (eyes squeezed shut, a sweat drop) until it passes. The source chips and the search box filter the logs, the time-range pills
// re-scale every chart, and the row headers fold their rows like the real ones. With reduced
// motion it holds one moment, in the middle of a burst.

type Source = "Application" | "HTTP" | "Build";
type RangeId = "15m" | "1h" | "24h";
type Key = "cpu" | "mem" | "rx" | "tx" | "read" | "write" | "vol" | "req" | "err" | "lApp" | "lHttp" | "lBuild";
type Log = { id: number; t: number; source: Source; text: string; status?: number };
type Sim = { t: number; s: Record<Key, number[]>; logs: Log[]; requests: number; nextId: number };

const N = 30; // points per chart
const TICK = 1400; // ms per point
const BURST = 22; // points between bursts
const KEYS: Key[] = ["cpu", "mem", "rx", "tx", "read", "write", "vol", "req", "err", "lApp", "lHttp", "lBuild"];
const SOURCES: Source[] = ["Application", "HTTP", "Build"];
const VOLUME_MIB = 1024;
const RANGES: { id: RangeId; label: string; short: string; step: number; scale: number; seed: number }[] = [
  { id: "15m", label: "Last 15 minutes", short: "15m", step: 30, scale: 0.4, seed: 151 },
  { id: "1h", label: "Last 1 hour", short: "1h", step: 120, scale: 1, seed: 601 },
  { id: "24h", label: "Last 24 hours", short: "24h", step: 2880, scale: 24, seed: 2401 },
];
const NOW = 21 * 3600 + 32 * 60; // 21:32:00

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

const pad = (n: number) => String(n).padStart(2, "0");
function clock(s: number, seconds = true) {
  const d = ((Math.floor(s) % 86400) + 86400) % 86400;
  const hm = `${pad(Math.floor(d / 3600))}:${pad(Math.floor(d / 60) % 60)}`;
  return seconds ? `${hm}:${pad(d % 60)}` : hm;
}
const pick = <T,>(rng: () => number, xs: T[]) => xs[Math.floor(rng() * xs.length)];

const ips = ["34.40.36.215", "103.28.54.9", "182.253.16.70", "66.249.79.12", "2001:db8::2a", "149.154.167.91"];
const agents = ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)", "curl/8.10.1", "Googlebot/2.1", "Mozilla/5.0 (X11; FreeBSD amd64; rv:132.0)"];
const routes: [string, string, number][] = [["GET", "/", 200], ["GET", "/api/orders", 200], ["GET", "/assets/app-4f1c.js", 200], ["POST", "/api/checkout", 201], ["GET", "/healthz", 200], ["GET", "/favicon.ico", 304], ["GET", "/wp-login.php", 404], ["GET", "/api/products?page=2", 200]];

function httpLine(rng: () => number, burst: boolean): Pick<Log, "text" | "status"> {
  const [method, path, ok] = burst && rng() < 0.45 ? ["POST", "/api/checkout", 502] as const : pick(rng, routes);
  const ms = ok === 502 ? (30 + rng() * 30).toFixed(0) + "s" : (1 + rng() * 40).toFixed(1) + "ms";
  const size = ok === 304 ? 0 : ok === 502 ? 157 : Math.round(180 + rng() * 9000);
  return { status: ok, text: `${pick(rng, ips)} - - "${method} ${path} HTTP/2.0" ${ok} ${size} "-" "${pick(rng, agents)}" ${ms}` };
}
const appLines = ["Payment confirmed for order #%", "GET /api/orders served from cache", "Sent receipt for order #%", "Worker heartbeat ok", "Queue drained (% jobs)"];
const burstApp = ["upstream timeout talking to payments-api", "retrying payment for order #% (2/3)"];
const buildLines = ["Build started for main @ 7c3f1a9", "Installing dependencies", "Build finished in 18 s", "Rolling out to 2 cells"];

/** The next point of every series. Bursts come every BURST points and last four. */
function nextPoints(sim: Sim, rng: () => number, scale: number) {
  const k = sim.t % BURST;
  const burst = k < 4;
  const last = (key: Key) => sim.s[key][sim.s[key].length - 1] ?? 0;
  const day = scale > 10 ? 0.6 + 0.6 * Math.sin((sim.t / N) * Math.PI * 2) : 1;
  const req = Math.round((burst ? 14 + rng() * 9 : rng() * 5 * day) * scale);
  const err = burst ? Math.round((2 + rng() * 4) * Math.max(1, scale * 0.6)) : rng() < 0.05 ? 1 : 0;
  const quiet = rng() < 0.12; // a quiet moment, network drops to almost nothing
  return {
    cpu: burst ? 18 + rng() * 21 : rng() * 2.4 * day,
    mem: Math.max(150, Math.min(196, last("mem") + (burst ? 4 + rng() * 5 : (163 - last("mem")) * 0.3 + (rng() - 0.5) * 1.6))),
    rx: quiet ? rng() * 2 : burst ? 160 + rng() * 260 : (8 + rng() * 22) * day,
    tx: quiet ? rng() * 2 : burst ? 420 + rng() * 640 : (6 + rng() * 18) * day,
    read: rng() < 0.1 ? 2000 + rng() * 6000 : 0,
    write: burst ? 6000 + rng() * 12000 : rng() < 0.15 ? 1000 + rng() * 4000 : 0,
    vol: Math.min(VOLUME_MIB * 0.9, last("vol") + (rng() < 0.3 ? 0.4 * Math.min(scale, 2) : 0)),
    req,
    err: Math.min(err, req),
    lApp: Math.round((burst ? 3 + rng() * 4 : rng() * 2) * scale),
    lHttp: req,
    lBuild: k === BURST - 8 ? Math.round(4 * Math.max(1, scale * 0.3)) : 0,
  } satisfies Record<Key, number>;
}

function step(sim: Sim, rng: () => number, scale: number, holdLogs: boolean): Sim {
  const p = nextPoints(sim, rng, scale);
  const t = sim.t + 1;
  const next: Sim = { ...sim, t, s: { ...sim.s }, requests: sim.requests + p.req };
  for (const key of KEYS) next.s[key] = [...sim.s[key].slice(-(N - 1)), p[key]];
  if (!holdLogs) {
    const burst = sim.t % BURST < 4;
    const added: Log[] = [];
    const lines = burst ? 3 : rng() < 0.75 ? 1 : 2;
    for (let i = 0; i < lines; i++) {
      const roll = rng();
      let line: Omit<Log, "id" | "t">;
      if (roll < 0.66) line = { source: "HTTP", ...httpLine(rng, burst) };
      else line = { source: "Application", text: pick(rng, burst ? burstApp : appLines).replace("%", String(Math.round(8800 + t * 3 + rng() * 9))) };
      added.push({ id: next.nextId++, t: t * 1.4 + i * 0.3, ...line });
    }
    const b = sim.t % BURST - (BURST - 9);
    if (b >= 0 && b < buildLines.length) added.push({ id: next.nextId++, t: t * 1.4 + 0.9, source: "Build", text: buildLines[b] });
    next.logs = [...sim.logs, ...added].slice(-80);
  }
  return next;
}

/** A warm state, a few points into a burst so the first look already has a story in it. */
function warmUp(range: (typeof RANGES)[number]) {
  const rng = generator(range.seed);
  let sim: Sim = { t: 0, s: Object.fromEntries(KEYS.map((k) => [k, [] as number[]])) as Record<Key, number[]>, logs: [], requests: 0, nextId: 0 };
  sim.s.mem = [163];
  sim.s.vol = [300];
  for (let i = 0; i < BURST * 2 + 2; i++) sim = step(sim, rng, range.scale, false);
  return { sim, rng };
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

// ---- formatting ----
function bytes(v: number, rate = false) {
  const units = ["B", "KiB", "MiB", "GiB"];
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : v < 100 ? v.toFixed(1) : Math.round(v)} ${units[i]}${rate ? "/s" : ""}`;
}
const mib = (v: number) => bytes(v * 1024 * 1024);
const pct = (v: number) => `${v.toFixed(1)}%`;
const num = (v: number) => (v >= 10000 ? `${(v / 1000).toFixed(1)}K` : String(Math.round(v)));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

// ---- charts ----

/** A smooth line through the samples, so the charts read as a dashboard rather than pixel art. */
function curve(xs: number[], max: number, w = 100, h = 100) {
  if (!xs.length) return "";
  const dx = w / (N - 1);
  const off = N - xs.length;
  const y = (v: number) => h - (v / max) * h * 0.92;
  const pts = xs.map((v, i) => [(off + i) * dx, y(v)] as const);
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const c = (x1 - x0) / 3;
    d += `C${(x0 + c).toFixed(2)},${y0.toFixed(2)} ${(x1 - c).toFixed(2)},${y1.toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  return d;
}

function Spark({ xs, color }: { xs: number[]; color: string }) {
  const max = Math.max(1, ...xs) * 1.05;
  const line = curve(xs, max, 100, 32);
  const start = N - xs.length === 0 ? 0 : ((N - xs.length) * 100) / (N - 1);
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-2 block h-7 w-full" aria-hidden>
      <path d={`${line}V32H${start.toFixed(2)}Z`} fill={color} opacity="0.16" />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The volume gauge as a smooth arc: a track, then a lit stroke up to the share in use. */
function HaloGauge({ value }: { value: number }) {
  const t = Math.max(0, Math.min(100, value));
  const arc = "M 4 18 A 14 14 0 0 1 32 18";
  return (
    <div className="mx-auto flex w-[5.5rem] flex-col items-center sm:w-24">
      <svg viewBox="0 0 36 22" className="block w-full overflow-visible" aria-hidden="true">
        <path d={arc} fill="none" stroke="var(--mon-halo-off)" strokeWidth="3" strokeLinecap="round" />
        {t > 0 && (
          <path
            d={arc}
            fill="none"
            stroke="var(--mon-halo)"
            strokeWidth="3"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${t} 100`}
            className="mon-halo-lit"
          />
        )}
      </svg>
      <p className="-mt-1.5 font-mono text-sm leading-none tabular-nums sm:text-base">{t.toFixed(1)}%</p>
    </div>
  );
}

/** Solid stacked bars, one per bucket with a small gap between them; errors in ember on top. */
function StackedBars({ base, top, colors }: { base: number[][]; top?: number[]; colors: string[] }) {
  const totals = base[0].map((_, i) => base.reduce((a, s) => a + (s[i] ?? 0), 0));
  const max = Math.max(4, ...totals) * 1.08;
  const off = N - base[0].length;
  return (
    <div className="flex h-24 items-stretch" aria-hidden="true">
      {Array.from({ length: off }, (_, i) => <div key={`pad-${i}`} className="flex-1" />)}
      {base[0].map((_, i) => {
        const err = Math.min(top?.[i] ?? 0, base[0][i] ?? 0);
        const parts = base.map((s, j) => ({ v: j === 0 ? (s[i] ?? 0) - err : (s[i] ?? 0), fill: colors[j] }));
        if (top) parts.push({ v: err, fill: "var(--mon-bad)" });
        const last = parts.reduce((n, p, j) => (p.v > 0 ? j : n), -1);
        return (
          <div key={i} className="flex min-w-0 flex-1 flex-col-reverse justify-start px-px">
            {parts.map((p, j) => p.v > 0 ? <div key={j} className={cn(j === last && "rounded-t-sm")} style={{ height: `${(p.v / max) * 100}%`, background: p.fill }} /> : null)}
          </div>
        );
      })}
    </div>
  );
}

type Line = { label: string; xs: number[]; color: string; area?: boolean };
function TimeSeries({ title, lines, fmt, axis, ceiling }: { title: string; lines: Line[]; fmt: (v: number) => string; axis: string[]; ceiling?: number }) {
  const max = ceiling ?? Math.max(1, ...lines.flatMap((l) => l.xs)) * 1.1;
  return (
    <div className="min-w-0 border bg-background p-3">
      <p className="truncate text-xs font-medium">{title}</p>
      <div className="relative mt-2">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-20 w-full border-b" aria-hidden>
          {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--border)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />)}
          {lines.map((l) => {
            const d = curve(l.xs, max);
            return (
              <g key={l.label}>
                {l.area && <path d={`${d}V100H${(((N - l.xs.length) * 100) / (N - 1)).toFixed(2)}Z`} fill={l.color} opacity="0.18" />}
                <path d={d} fill="none" stroke={l.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        <span className="absolute top-0 left-0 bg-background/80 pr-1 font-mono text-[9px] leading-none text-muted-foreground">{fmt(max)}</span>
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">{axis.map((a, i) => <span key={i}>{a}</span>)}</div>
      <table className="mt-2 w-full font-mono text-[10px] tabular-nums">
        <thead><tr className="text-muted-foreground"><th className="text-left font-normal" /><th className="text-right font-normal">Last</th><th className="text-right font-normal">Mean</th><th className="text-right font-normal">Max</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.label}>
              <td className="pr-2 text-left whitespace-nowrap"><span className="mr-1.5 inline-block size-2 align-middle" style={{ background: l.color }} />{l.label}</td>
              <td className="text-right">{fmt(l.xs[l.xs.length - 1] ?? 0)}</td>
              <td className="pl-2 text-right text-muted-foreground">{fmt(mean(l.xs))}</td>
              <td className="pl-2 text-right text-muted-foreground">{fmt(Math.max(0, ...l.xs))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tile({ label, value, children, hot }: { label: string; value?: string; children?: ReactNode; hot?: boolean }) {
  return (
    <div className={cn("min-w-0 border bg-background p-3 transition-colors", hot && "border-[var(--mon-bad)]/60")}>
      <p className="truncate text-[11px] text-muted-foreground">{label}</p>
      {value && <p className={cn("mt-1 truncate font-mono text-lg leading-tight tabular-nums sm:text-xl", hot && "text-[var(--mon-bad)]")}>{value}</p>}
      {children}
    </div>
  );
}

type Row = "overview" | "traffic" | "resources";
const ROWS: { id: Row; label: string }[] = [{ id: "overview", label: "Overview" }, { id: "traffic", label: "Traffic & logs" }, { id: "resources", label: "Resources" }];

export function LiveMonitoring() {
  const [rangeId, setRangeId] = useState<RangeId>("1h");
  const range = RANGES.find((r) => r.id === rangeId)!;
  const engine = useRef(warmUp(range));
  const [sim, setSim] = useState(engine.current.sim);
  const [visible, setVisible] = useState(false);
  const [hold, setHold] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [query, setQuery] = useState("");
  const [folded, setFolded] = useState<Row[]>([]);
  const [tab, setTab] = useState<Row>("overview");
  const [spin, setSpin] = useState(0);
  const reduced = usePrefersReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const holdRef = useRef(hold);
  holdRef.current = hold;

  const reset = (r: (typeof RANGES)[number]) => {
    engine.current = warmUp(r);
    setSim(engine.current.sim);
  };

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "0px 0px -5% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || reduced) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSim((s) => step(s, engine.current.rng, range.scale, holdRef.current));
    }, TICK);
    return () => clearInterval(id);
  }, [visible, reduced, range.scale]);

  const s = sim.s;
  const last = (k: Key) => s[k][s[k].length - 1] ?? 0;
  const burst = (sim.t - 1) % BURST < 4;
  const volPct = (last("vol") / VOLUME_MIB) * 100;
  const now = NOW + sim.t * 1.4;
  const axis = [0, Math.floor(N / 2), N - 1].map((i) => clock(now - (N - 1 - i) * range.step, range.step < 60));
  const needle = query.trim().toLowerCase();
  const shown = sim.logs.filter((l) => (!sources.length || sources.includes(l.source)) && (!needle || l.text.toLowerCase().includes(needle))).slice(-7);
  const open = (r: Row) => !folded.includes(r);
  const fold = (r: Row) => setFolded((f) => (f.includes(r) ? f.filter((x) => x !== r) : [...f, r]));
  const rowClass = (r: Row) => cn("border-b last:border-b-0", tab !== r && "max-sm:hidden");

  const header = (r: Row, extra?: ReactNode) => (
    <button type="button" onClick={() => fold(r)} aria-expanded={open(r)} className="hidden w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium hover:bg-muted/40 sm:flex">
      <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !open(r) && "-rotate-90")} aria-hidden />
      {ROWS.find((x) => x.id === r)!.label}
      {extra}
    </button>
  );

  return (
    <div ref={box} className="live-mon mt-10 min-w-0 border bg-card shadow-sm" role="region" aria-label="An illustration of a service's logs and monitoring dashboard, with made-up data">
      {/* Filter bar, as in the console */}
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5 text-xs sm:px-4">
        <span className="text-muted-foreground">Source</span>
        {SOURCES.map((source) => {
          const on = sources.includes(source);
          return (
            <button key={source} type="button" aria-pressed={on} onClick={() => setSources((x) => (on ? x.filter((y) => y !== source) : [...x, source]))} className={cn("border px-2 py-0.5 transition-colors", on ? "border-primary/40 bg-primary/10 text-primary" : "bg-muted/40 hover:bg-muted")}>
              {source}
            </button>
          );
        })}
        <label className="hidden items-center gap-1.5 border px-2 py-0.5 text-muted-foreground focus-within:border-ring md:inline-flex">
          <Search className="size-3 shrink-0" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search the example logs" className="w-24 bg-transparent text-foreground outline-none placeholder:text-muted-foreground lg:w-32" />
        </label>
        <div className="flex items-center gap-2 max-sm:w-full sm:ml-auto">
          <div className="flex border" role="group" aria-label="Time range">
            {RANGES.map((r) => (
              <button key={r.id} type="button" aria-pressed={r.id === rangeId} title={r.label} onClick={() => { setRangeId(r.id); reset(r); }} className={cn("px-2 py-0.5 transition-colors not-first:border-l", r.id === rangeId ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                <span className="sm:hidden">{r.short}</span><span className="hidden sm:inline">{r.label}</span>
              </button>
            ))}
          </div>
          <button type="button" aria-label="Refresh" onClick={() => { setSpin((n) => n + 1); reset(range); }} className="border p-1 hover:bg-muted">
            <RefreshCw key={spin} className={cn("size-3", spin && "mon-spin")} aria-hidden />
          </button>
          <span className="ml-auto inline-flex items-center gap-1.5 border border-dashed px-2 py-0.5 text-muted-foreground">
            <span className={cn("size-1.5 bg-success", !reduced && visible && "live")} aria-hidden />
            Illustrative
          </span>
        </div>
      </div>

      {/* Mobile: one row at a time */}
      <div className="flex border-b text-xs sm:hidden" role="tablist">
        {ROWS.map((r) => (
          <button key={r.id} type="button" role="tab" aria-selected={tab === r.id} onClick={() => setTab(r.id)} className={cn("flex-1 border-b-2 px-2 py-2", tab === r.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground")}>{r.label}</button>
        ))}
      </div>

      <div className={rowClass("overview")}>
        {header("overview")}
        {open("overview") && (
          <div className="grid grid-cols-2 gap-2 bg-muted/20 p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-6" aria-hidden>
            <Tile label="CPU" value={pct(last("cpu"))} hot={burst}><Spark xs={s.cpu} color="var(--mon-cpu)" /></Tile>
            <Tile label="Memory" value={`${Math.round(last("mem"))} MiB`}>
              <div className="mt-3.5 h-2 border bg-muted/40"><div className="h-full bg-[var(--mon-mem)] transition-[width] duration-700" style={{ width: `${(last("mem") / 512) * 100}%` }} /></div>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">of 512 MiB</p>
            </Tile>
            <Tile label="Network in" value={bytes(last("rx"), true)}><Spark xs={s.rx} color="var(--mon-rx)" /></Tile>
            <Tile label="Network out" value={bytes(last("tx"), true)}><Spark xs={s.tx} color="var(--mon-tx)" /></Tile>
            <Tile label="Requests" value={num(sim.requests)}>
              <p className={cn("mt-3 font-mono text-[10px]", s.err.some(Boolean) ? "text-[var(--mon-bad)]" : "text-muted-foreground")}>{s.err.reduce((a, b) => a + b, 0)} errors · 5xx</p>
            </Tile>
            <Tile label="Volume"><HaloGauge value={volPct} /><p className="text-center font-mono text-[10px] text-muted-foreground">{mib(last("vol"))} of 1 GiB</p></Tile>
          </div>
        )}
      </div>

      <div className={rowClass("traffic")}>
        {header("traffic", burst && !reduced ? <span className="ml-2 font-mono text-[11px] font-normal text-[var(--mon-bad)]">burst · 502s</span> : null)}
        {open("traffic") && (
          <div className="grid gap-2 bg-muted/20 p-3 sm:p-4 lg:grid-cols-2">
            <div className="relative min-w-0 border bg-background p-3" aria-hidden>
              <div className="flex h-7 items-center justify-between gap-2">
                <p className="text-xs font-medium">HTTP requests</p>
                <div className="flex items-center gap-2">
                  <span className={cn("font-mono text-[10px]", burst ? "text-[var(--mon-bad)]" : "text-muted-foreground")}>{burst ? "502s, on it" : "all good"}</span>
                  <span className={cn("inline-block", burst && !reduced && "mon-shake")}><PixelMiniMascot panic={burst} className="h-7 w-auto" /></span>
                </div>
              </div>
              <div className="mt-1"><StackedBars base={[s.req]} top={s.err} colors={["var(--mon-req)"]} /></div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">{axis.map((a, i) => <span key={i}>{a}</span>)}</div>
              <div className="mt-2 flex gap-3 font-mono text-[10px]"><span><span className="mr-1 inline-block size-2 bg-[var(--mon-req)] align-middle" />2xx–4xx</span><span><span className="mr-1 inline-block size-2 bg-[var(--mon-bad)] align-middle" />5xx</span></div>
            </div>
            <div className="min-w-0 border bg-background p-3" aria-hidden>
              <div className="flex h-7 items-center justify-between gap-2"><p className="text-xs font-medium">Log lines</p><p className="font-mono text-[10px] text-muted-foreground">by source · per {range.step < 60 ? `${range.step}s` : `${range.step / 60}m`}</p></div>
              <div className="mt-1"><StackedBars base={[s.lHttp, s.lApp, s.lBuild]} colors={["var(--mon-ok)", "var(--mon-cpu)", "var(--mon-tx)"]} /></div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">{axis.map((a, i) => <span key={i}>{a}</span>)}</div>
              <div className="mt-2 flex gap-3 font-mono text-[10px]"><span><span className="mr-1 inline-block size-2 bg-[var(--mon-ok)] align-middle" />http</span><span><span className="mr-1 inline-block size-2 bg-[var(--mon-cpu)] align-middle" />app</span><span><span className="mr-1 inline-block size-2 bg-[var(--mon-tx)] align-middle" />build</span></div>
            </div>
            <div className="min-w-0 border bg-background p-3 lg:col-span-2" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
              <div className="flex items-baseline justify-between gap-2"><p className="text-xs font-medium">Logs</p><p className="font-mono text-[10px] text-muted-foreground">{hold ? "paused while you read" : "newest last"}</p></div>
              <div className="mt-2 grid h-[9.5rem] content-end gap-1 overflow-hidden font-mono text-[11px] leading-snug" aria-live="off">
                {shown.length ? shown.map((log) => {
                  const src = log.source === "HTTP" ? "http" : log.source === "Application" ? "app" : "build";
                  const tone = log.status ? (log.status >= 500 ? "bad" : log.status >= 400 ? "warn" : log.status >= 300 ? "dim" : "ok") : log.text.includes("timeout") || log.text.includes("retrying") ? "bad" : undefined;
                  return (
                    <p key={log.id} className={cn("log-in flex min-w-0 gap-2 sm:gap-3", tone === "bad" && "text-[var(--mon-bad)]")}>
                      <span className="shrink-0 text-muted-foreground tabular-nums">{clock(NOW + log.t)}</span>
                      <span className={cn("w-10 shrink-0", src === "http" ? "text-[var(--mon-ok)]" : src === "build" ? "text-[var(--mon-tx)]" : "text-[var(--mon-cpu)]")}>[{src}]</span>
                      {log.status ? <span className={cn("shrink-0 px-1 tabular-nums", tone === "ok" && "bg-[var(--mon-ok)]/15 text-[var(--mon-ok)]", tone === "bad" && "bg-[var(--mon-bad)]/15", tone === "warn" && "bg-warning/15 text-warning", tone === "dim" && "text-muted-foreground")}>{log.status}</span> : null}
                      <span className="min-w-0 truncate">{log.text}</span>
                    </p>
                  );
                }) : <p className="text-muted-foreground">No lines match.</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className={rowClass("resources")}>
        {header("resources")}
        {open("resources") && (
          <div className="grid gap-2 bg-muted/20 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
            <TimeSeries title="CPU" axis={axis} fmt={pct} lines={[{ label: "cpu", xs: s.cpu, color: "var(--mon-cpu)", area: true }]} />
            <TimeSeries title="Memory" axis={axis} fmt={mib} lines={[{ label: "resident", xs: s.mem, color: "var(--mon-mem-line)", area: true }]} />
            <TimeSeries title="Network" axis={axis} fmt={(v) => bytes(v, true)} lines={[{ label: "rx", xs: s.rx, color: "var(--mon-rx)" }, { label: "tx", xs: s.tx, color: "var(--mon-tx)" }]} />
            <TimeSeries title="Disk I/O" axis={axis} fmt={(v) => bytes(v, true)} lines={[{ label: "read", xs: s.read, color: "var(--mon-req)" }, { label: "write", xs: s.write, color: "var(--mon-tx)" }]} />
            <div className="sm:col-span-2 lg:col-span-2"><TimeSeries title="Volume usage" axis={axis} fmt={mib} ceiling={Math.max(VOLUME_MIB / 2, ...s.vol) * 1.1} lines={[{ label: "data", xs: s.vol, color: "var(--mon-halo)", area: true }]} /></div>
          </div>
        )}
      </div>
    </div>
  );
}
