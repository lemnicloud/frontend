const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "3 minutes ago" for a PocketBase date string. */
export function timeAgo(date?: string) {
  if (!date) return "";
  const seconds = (new Date(date.replace(" ", "T")).getTime() - Date.now()) / 1000;
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

export function shortSha(sha?: string) {
  return sha ? sha.slice(0, 7) : "";
}

export function formatMemory(mb: number) {
  return mb >= 1024 ? `${+(mb / 1024).toFixed(2)} GB` : `${mb} MB`;
}

/** Volume and repository sizes. One unit is 1024² bytes, the unit storage billing rounds up to. */
export function formatStorage(mb: number) {
  return mb >= 1024 ? `${+(mb / 1024).toFixed(2)} GiB` : `${mb} MiB`;
}

export function formatCpu(cpu: number) {
  return `${+cpu.toFixed(2)} vCPU`;
}

const creditShort = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const creditExact = new Intl.NumberFormat("en", { minimumFractionDigits: 6, maximumFractionDigits: 6 });

/** Top bar and the settings balance. Credits are billionths, so 1200000000 shows as "1.20". */
export function formatCredits(n: number) {
  return creditShort.format(n / 1000000000);
}

/** Hour, day, and month rates start from six decimals. Credits are billionths. */
function formatCreditsExact(n: number) {
  return creditExact.format(n / 1000000000);
}

/** Hour, day, and month rates. Six decimals with trailing zeros removed: "0.000060" is "0.00006". */
export function formatCreditsTrimmed(n: number) {
  return formatCreditsExact(n).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export interface Repo {
  host: string;
  path: string;
  name: string;
  transport: "https" | "ssh";
  /** A username and password in an https URL: they belong in a Git over HTTPS secret instead. */
  hasCredentials: boolean;
}

/** An scp-like SSH address: [user@]host:path. */
const SCP_REPO = /^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([A-Za-z0-9._~/-]+)$/;

/**
 * Splits a Git URL into what's safe to show: host and path, never credentials. It takes
 * https:// URLs, ssh:// URLs and scp-like addresses such as git@github.com:owner/repo.git.
 */
export function parseRepo(url: string): Repo | null {
  const s = url.trim();
  const cut = (host: string, rawPath: string, transport: Repo["transport"], hasCredentials = false): Repo | null => {
    const path = rawPath.replace(/^\/+/, "").replace(/\.git$/, "").replace(/\/$/, "");
    if (!host || !path) return null;
    return { host, path, name: path.split("/").pop() ?? "", transport, hasCredentials };
  };
  const scp = !s.includes("://") ? SCP_REPO.exec(s) : null;
  if (scp) return scp[2].startsWith("/") ? null : cut(scp[1], scp[2], "ssh");
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.search || u.hash || !u.host) return null;
  // The web page is on the host without the SSH port.
  if (u.protocol === "ssh:") return u.password ? null : cut(u.hostname, u.pathname, "ssh");
  if (u.protocol !== "https:") return null;
  return cut(u.host, u.pathname, "https", !!(u.username || u.password));
}

/** A namespace slug or user handle. At most 24 characters, with no "--". The limit is unchanged. */
const slugMax = 24;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A service name: 3 to 50 characters, which leaves room for its branches' names. */
export const serviceNameMax = 50;
/** A branch's name, its parent's and a suffix, can be a whole DNS label. */
export const branchNameMax = 63;
/** 3 to 50 characters. */
export const SERVICE_NAME = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

/** A slug or handle. Consecutive hyphens collapse, so "--" cannot be typed. A trailing hyphen is kept until a letter follows. */
export function toSlug(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+/, "")
    .slice(0, slugMax);
}

/** A DNS label from anything (a repo name, typically).
 *  A trailing hyphen is kept so it can be typed; the form rejects it until a letter follows.
 *  Underscores are not allowed in a hostname, so they become hyphens. */
export function toServiceName(s: string, max = 63) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, max);
}

/** A volume name: letters, digits, hyphens and underscores. A trailing hyphen or
 *  underscore is kept so it can be typed. */
export function toVolumeName(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[_-]+/, "")
    .slice(0, 63);
}

/** Letters, digits, and hyphens or underscores in the middle. */
export const VOLUME_NAME = /^[a-z0-9]([a-z0-9_-]{0,61}[a-z0-9])?$/;

/** Parses KEY=VALUE lines from a pasted .env file. */
export function parseDotenv(text: string) {
  const out: { key: string; value: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.replace(/^export\s+/, "").match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    out.push({ key: m[1], value });
  }
  return out;
}

/** An IPv4 CIDR as [first address, prefix length], or null. */
function parseCidr(s: string): [number, number] | null {
  const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number);
  const bits = Number(m[5]);
  if (parts.some((p) => p > 255) || bits > 32) return null;
  return [((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0, bits];
}

const mask = (bits: number) => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);
const privateRanges = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"].map((r) => parseCidr(r)!);

/** What's wrong with a network's IP range, the same rules the backend applies; "" if nothing. */
export function checkRange(s: string) {
  const c = parseCidr(s);
  if (!c) return "Use CIDR notation, for example 10.10.0.0/16.";
  const [addr, bits] = c;
  if (((addr & mask(bits)) >>> 0) !== addr) return "Use the range's first address.";
  if (bits < 8 || bits > 28) return "Use a range between /8 and /28.";
  if (!privateRanges.some(([p, pb]) => bits >= pb && ((addr & mask(pb)) >>> 0) === p)) return "Use a private range: 10.0.0.0/8, 172.16.0.0/12 or 192.168.0.0/16.";
  return "";
}

export function rangesOverlap(a: string, b: string) {
  const x = parseCidr(a);
  const y = parseCidr(b);
  if (!x || !y) return false;
  const bits = Math.min(x[1], y[1]);
  return ((x[0] & mask(bits)) >>> 0) === ((y[0] & mask(bits)) >>> 0);
}

/** A /16 in 10.0.0.0/8 that doesn't overlap any of the given ranges. */
export function suggestRange(taken: string[]) {
  for (let n = 10; n < 256; n += 10) {
    const r = `10.${n}.0.0/16`;
    if (!taken.some((t) => rangesOverlap(t, r))) return r;
  }
  return "10.0.0.0/16";
}

/** The same repository over the other transport: git@host:path.git, or https://host/path.git. */
export function switchRepoTransport(repo: Repo): string {
  return repo.transport === "https" ? `git@${repo.host}:${repo.path}.git` : `https://${repo.host}/${repo.path}.git`;
}
