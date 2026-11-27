// Schedules are five-field UTC cron expressions. The backend parses them to run and validate
// schedules; the console parses them the same way to preview runs and estimate costs.

const cronMacros: Record<string, string> = { "@hourly": "0 * * * *", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@weekly": "0 0 * * 0", "@monthly": "0 0 1 * *", "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *" };
const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const minuteMs = 60_000;
const dayMs = 86_400_000;
/** The backend refuses an expression with no run within five years. */
const horizonMs = 5 * 366 * dayMs;

export type Cron = {
  minute: Set<number>;
  hour: Set<number>;
  dom: Set<number>;
  month: Set<number>;
  dow: Set<number>;
  domStar: boolean;
  dowStar: boolean;
};

/** One cron field as the values it allows, or null when it isn't valid. Follows the backend's parser:
    lists, ranges, steps, `*` and `?`, and month and weekday names. */
function cronField(field: string, min: number, max: number, names?: string[]): Set<number> | null {
  const value = (s: string) => {
    const i = names?.indexOf(s.toLowerCase()) ?? -1;
    if (i >= 0) return i + min;
    return /^\d+$/.test(s) ? Number(s) : NaN;
  };
  const out = new Set<number>();
  for (const part of field.split(",")) {
    const [range, stepText, extra] = part.split("/");
    if (extra !== undefined) return null;
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return null;
    let lo: number, hi: number;
    if (range === "*" || range === "?") [lo, hi] = [min, max];
    else if (range.includes("-")) {
      const [a, b] = range.split("-");
      [lo, hi] = [value(a), value(b)];
    } else {
      lo = value(range);
      hi = stepText === undefined ? lo : max;
    }
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < min || hi > max || lo > hi) return null;
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

/** A parsed expression, or null when it isn't valid. */
export function parseCron(expression: string): Cron | null {
  const text = cronMacros[expression.trim().replace(/\s+/g, " ")] ?? expression.trim();
  const parts = text.split(/\s+/);
  if (parts.length !== 5) return null;
  const minute = cronField(parts[0], 0, 59);
  const hour = cronField(parts[1], 0, 23);
  const dom = cronField(parts[2], 1, 31);
  const month = cronField(parts[3], 1, 12, monthNames);
  const dow = cronField(parts[4], 0, 6, dayNames);
  if (!minute || !hour || !dom || !month || !dow) return null;
  return { minute, hour, dom, month, dow, domStar: /^[*?]/.test(parts[2]), dowStar: /^[*?]/.test(parts[4]) };
}

// As in the backend: a starred day field means the other one decides; with both set, either matches.
function dayMatches(c: Cron, d: Date) {
  const dom = c.dom.has(d.getUTCDate());
  const dow = c.dow.has(d.getUTCDay());
  return c.domStar || c.dowStar ? dom && dow : dom || dow;
}

/** The first run after `after`, or null when there is none within five years. Skips whole months,
    days and hours that can't match, so rare schedules stay fast. */
export function cronNext(c: Cron, after: Date): Date | null {
  const end = after.getTime() + horizonMs;
  let t = Math.floor(after.getTime() / minuteMs) * minuteMs + minuteMs;
  while (t <= end) {
    const d = new Date(t);
    if (!c.month.has(d.getUTCMonth() + 1)) t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    else if (!dayMatches(c, d)) t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    else if (!c.hour.has(d.getUTCHours())) t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours() + 1);
    else if (!c.minute.has(d.getUTCMinutes())) t += minuteMs;
    else return d;
  }
  return null;
}

/** The next `count` runs after `from`. null when the expression isn't valid; fewer than `count`
    (possibly none) when it doesn't run that often within five years. */
export function cronNextRuns(expression: string, from: Date, count: number): Date[] | null {
  const c = parseCron(expression);
  if (!c) return null;
  const runs: Date[] = [];
  for (let next = cronNext(c, from); next && runs.length < count; next = cronNext(c, next)) runs.push(next);
  return runs;
}

/** How many times an expression runs after `from`, up to and including `days` days later.
    null when the expression isn't valid. */
export function cronRunsWithin(expression: string, from: Date, days: number): number | null {
  const c = parseCron(expression);
  if (!c) return null;
  const end = from.getTime() + days * dayMs;
  let runs = 0;
  for (let next = cronNext(c, from); next && next.getTime() <= end; next = cronNext(c, next)) runs++;
  return runs;
}
