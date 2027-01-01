// Calendar arithmetic shared by the app and the Worker.
//
// Dates are 'YYYY-MM-DD' strings and times are minutes since midnight, on
// purpose: a diary day is a calendar idea, and turning it into a timestamp
// too early is how entries slide to the wrong day after a flight or a
// clock change. Only wallToUtc crosses over, using the IANA zone.

export const DAY_MS = 86_400_000;

export const pad = (n: number) => String(n).padStart(2, '0');

const utc = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, n: number) => fromUtc(utc(date) + n * DAY_MS);
export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY_MS);
export const weekday = (date: string) => new Date(utc(date)).getUTCDay(); // 0 = Sunday
export const addMonths = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(Date.UTC(y!, m! - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d!, last))}`;
};
export const monthEnd = (date: string) => addDays(addMonths(date.slice(0, 7) + '-01', 1), -1);
export function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};
export const toHHMM = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

const fmts = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmts.set(tz, f);
  }
  return f;
}

/** The wall clock in a zone at an instant. */
export function wallClock(ms: number, tz: string): { date: string; min: number } {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(ms)) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

/**
 * The instant at which a zone's clock reads `date` + `min`. `min` may run
 * past 1440 (1 a.m. tonight belongs to today's list). When clocks spring
 * forward over the time, it lands just after the gap rather than vanishing;
 * when they fall back, the first of the two is used.
 */
export function wallToUtc(date: string, min: number, tz: string): number {
  const target = utc(date) + min * 60_000;
  const offsetAt = (ms: number) => {
    const w = wallClock(ms, tz);
    return utc(w.date) + w.min * 60_000 - Math.floor(ms / 60_000) * 60_000;
  };
  const before = offsetAt(target - DAY_MS);
  const after = offsetAt(target + DAY_MS);
  const a = target - before;
  if (offsetAt(a) === before) return a; // valid, or the first of a repeated hour
  const b = target - after;
  if (offsetAt(b) === after) return b;
  return a; // in the gap: the pre-change offset puts it just past the jump
}

export const validTz = (tz: string) => {
  try { fmt(tz); return true; } catch { return false; }
};
