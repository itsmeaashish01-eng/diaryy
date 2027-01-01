// What the records mean: days, habits, rings, streaks, settings.

import { DEFAULT_REMINDERS, diaryDate, type Reminder } from '../../shared/reminders.ts';
import { addDays, diffDays, range, toMin, wallClock, weekday } from '../../shared/time.ts';
import { DAY_TYPES, DEFAULT_HABITS, LINES, type DayType, type Habit } from './content.ts';
import { field, getDoc, row, rows, storeVersion, type Row } from './store.ts';

export const YEAR = 2027;
export const START = '2027-01-01', END = '2027-12-31';

// ---- settings

export interface Settings {
  name: string; theme: 'system' | 'light' | 'dark'; readTarget: number;
  tzAuto: boolean; tz: string; dayStart: string; nightShift: number;
  quietOn: boolean; quietFrom: string; quietTo: string; maxPerDay: number;
}
const DEFAULTS: Settings = {
  name: 'Aashish', theme: 'system', readTarget: 45, tzAuto: true, tz: '', dayStart: '04:00', nightShift: 9,
  quietOn: true, quietFrom: '23:00', quietTo: '06:30', maxPerDay: 8,
};
export const settings = (): Settings => ({ ...DEFAULTS, ...row('settings') } as Settings);
export const deviceTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const zone = () => { const s = settings(); return s.tzAuto || !s.tz ? deviceTz() : s.tz; };

export const reminders = (): Reminder[] => {
  const custom = rows('reminder:').filter((r) => !DEFAULT_REMINDERS.some((d) => 'reminder:' + d.id === r.id))
    .map((r) => ({ id: r.id.slice(9), time: r.time ?? '12:00', title: r.title ?? 'Reminder', body: r.body ?? '', enabled: r.enabled !== false, ...(r.days ? { days: r.days } : {}) }));
  return [...DEFAULT_REMINDERS.map((d) => ({ ...d, ...row('reminder:' + d.id), id: d.id } as Reminder)), ...custom];
};

// ---- days

export const dayId = (date: string) => 'day:' + date;
export const day = (date: string): Row => row(dayId(date)) ?? { id: dayId(date) };

export function dayType(date: string): DayType {
  return field<DayType>(dayId(date), 'type') ?? (weekday(date) % 6 === 0 ? 'weekend' : 'work');
}
export const overnight = (date: string) => !!field(dayId(date), 'overnight');

export function overridesFor(dates: string[]) {
  const s = settings();
  const out: Record<string, { shift?: number; skip?: string[] }> = {};
  for (const d of dates) {
    const skip = [...DAY_TYPES[dayType(d)].skip];
    if (field(dayId(d), 'bad') || field(dayId(d), 'rest')) skip.push('goal', 'reading', 'podcast');
    const shift = overnight(d) ? s.nightShift * 60 : 0;
    if (skip.length || shift) out[d] = { ...(shift ? { shift } : {}), ...(skip.length ? { skip: [...new Set(skip)] } : {}) };
  }
  return out;
}

/** The diary day we're in, which at 1 a.m. is still the day before. */
export function today(now = Date.now()): string {
  const tz = zone(), w = wallClock(now, tz).date;
  return diaryDate({ tz, dayStart: toMin(settings().dayStart), overrides: overridesFor([addDays(w, -1)]) }, now);
}
export const nowMin = () => wallClock(Date.now(), zone()).min;

// ---- cached lookups (rebuilt when anything is written)

function cached<T>(make: () => T, also: () => string = () => '') {
  let v = '', val: T;
  return () => { const k = storeVersion() + also(); if (v !== k) { v = k; val = make(); } return val; };
}
export const habits = cached((): Habit[] => {
  const base = DEFAULT_HABITS.filter((h) => !field('habit:' + h.id, '_del')).map((h) => ({ ...h, ...row('habit:' + h.id), id: h.id }));
  const mine = rows('habit:').filter((r) => !DEFAULT_HABITS.some((h) => 'habit:' + h.id === r.id))
    .map((r) => ({ paused: false, core: false, days: [0, 1, 2, 3, 4, 5, 6], order: 999, ...r, id: r.id.slice(6), custom: true }) as unknown as Habit);
  return [...base, ...mine].sort((a, b) => a.order - b.order);
});
/** Removed habits too, so old days keep their history. */
export const habitName = (id: string) => habits().find((h) => h.id === id)?.name ?? DEFAULT_HABITS.find((h) => h.id === id)?.name ?? field<string>('habit:' + id, 'name') ?? id;

const byDate = (prefix: string) => cached(() => {
  const m = new Map<string, Row[]>();
  for (const r of rows(prefix)) { const l = m.get(r.date) ?? []; l.push(r); m.set(r.date, l); }
  return m;
});
export const reads = byDate('read:'), pods = byDate('pod:'), notes = byDate('note:'), events = cached(() => rows('event:'));

export const readMinutes = (date: string) => (reads().get(date) ?? []).reduce((n, r) => n + (r.minutes || 0), 0);
export const readTarget = (date: string) => Math.round(settings().readTarget * DAY_TYPES[dayType(date)].reading / 5) * 5;

const full = (v: unknown) => (Array.isArray(v) ? v.some((x) => String(x ?? '').trim()) : !!String(v ?? '').trim());

/**
 * 1 done, 0.5 partly, 0 not. A tick always wins; otherwise, if the app can
 * see that it happened (reading logged, gratitude written), it counts
 * without asking twice.
 */
export function habitValue(id: string, date: string): number {
  const d = getDoc(dayId(date))?.f;
  const own = d?.['h:' + id]?.[0];
  if (typeof own === 'number') return own;
  const g = (k: string) => d?.[k]?.[0];
  switch (id) {
    case 'read': { const m = readMinutes(date), t = settings().readTarget; return m >= t ? 1 : m > 0 ? 0.5 : 0; }
    case 'podcast': return (pods().get(date) ?? []).some((p) => p.completed !== false) ? 1 : 0;
    case 'concept': return (notes().get(date) ?? []).some((n) => n.kind === 'Medical concept') ? 1 : 0;
    case 'article': return (reads().get(date) ?? []).some((n) => n.kind === 'article') ? 1 : 0;
    case 'learned': return full(g('e.learn')) || (notes().get(date) ?? []).length || [...(reads().get(date) ?? []), ...(pods().get(date) ?? [])].some((x) => full(x.learned)) ? 1 : 0;
    case 'gratitude': return full(g('m.grateful')) ? 1 : 0;
    case 'mit': return g('goalDone') === 'yes' ? 1 : g('goalDone') === 'partly' ? 0.5 : 0;
    case 'plan': return full(g('e.tomorrow')) ? 1 : 0;
    case 'brushpm': return g('e.brush') === 'yes' ? 1 : 0;
  }
  return 0;
}

export const scheduled = (date: string) => habits().filter((h) => !h.paused && h.days.includes(weekday(date)));
export const coreFor = (date: string) => scheduled(date).filter((h) => h.core);
/** How many core habits make this a full day, given what kind of day it is. */
export const targetFor = (date: string) => Math.min(coreFor(date).length, field(dayId(date), 'rest') ? 1 : DAY_TYPES[dayType(date)].target);

export function habitRing(date: string) {
  const d = day(date);
  if (d.bad) {
    const done = ['eat', 'water', 'brush', 'breathe', 'rest'].filter((k) => d['b:' + k]).length;
    return { done, target: 5, share: done / 5 };
  }
  const done = coreFor(date).reduce((n, h) => n + habitValue(h.id, date), 0), target = targetFor(date);
  return { done, target, share: target ? Math.min(1, done / target) : 0 };
}

export type DayState = 'complete' | 'rest' | 'open';
/**
 * A day is complete when you reflected on it, or did at least half of what
 * that kind of day asks. Chosen rest and difficult days are neither success
 * nor failure: they hold a streak where it was.
 */
export function dayState(date: string): DayState {
  const d = day(date);
  if (d['e.done'] || habitRing(date).share >= 0.5) return 'complete';
  if (d.rest || d.bad) return 'rest';
  return 'open';
}

export const streaks = cached(() => {
  const now = today();
  const days = rows('day:').map((r) => r.id.slice(4)).filter((d) => d <= now).sort();
  if (!days.length) return { current: 0, longest: 0, completed: 0 };
  let run = 0, longest = 0, completed = 0;
  for (const d of range(days[0]!, now)) {
    const s = dayState(d);
    if (s === 'complete') { run++; longest = Math.max(longest, run); if (d >= START && d <= END) completed++; }
    else if (s === 'open' && d !== now) run = 0; // today isn't over
  }
  return { current: run, longest, completed };
}, today);

// ---- mood, 1 to 5; evening outranks morning because it has seen the day

export const mood = (date: string): number | null => field<number>(dayId(date), 'e.feeling') ?? field<number>(dayId(date), 'mood') ?? field<number>(dayId(date), 'm.feeling') ?? null;
export const sleep = (date: string): number | null => field<number>(dayId(date), 'm.sleep') ?? null;

export const goalFor = (date: string): string => field<string>(dayId(date), 'm.goal') || field<string>(dayId(addDays(date, -1)), 'e.tomorrow') || '';

/** Reminders that no longer need sending today. */
export function doneReminders(date: string): string[] {
  const d = day(date), out: string[] = [];
  if (d['m.done']) out.push('morning');
  if (habitValue('meal', date) || d['b:eat']) out.push('noon');
  if (d.goalDone) out.push('goal');
  if (habitValue('read', date) === 1 || readMinutes(date) >= Math.max(1, readTarget(date))) out.push('reading');
  if (habitValue('podcast', date) === 1) out.push('podcast');
  if (d['e.done']) out.push('evening');
  if ((habitValue('brushpm', date) && habitValue('floss', date)) || d['b:brush']) out.push('night');
  if (row('week:' + weekStart(date))?.done) out.push('weekly');
  for (const [k, v] of Object.entries(d)) if (k.startsWith('skip:') && v) out.push(k.slice(5));
  return out;
}

/** Weeks run Monday to Sunday, so Sunday's review looks at the week it ends. */
export const weekStart = (date: string) => addDays(date, -((weekday(date) + 6) % 7));

export const dayOfYear = (date: string) => diffDays(`${date.slice(0, 4)}-01-01`, date) + 1;
export const lineFor = (date: string) => LINES[(dayOfYear(date) - 1) % LINES.length]!;

// ---- planner

export function occursOn(e: Row, date: string): boolean {
  if (date < e.date || (e.until && date > e.until)) return false;
  if ((e.except as string[] | undefined)?.includes(date)) return false;
  switch (e.repeat) {
    case 'daily': return true;
    case 'weekly': return weekday(date) === weekday(e.date);
    case 'monthly': return date.slice(8) === e.date.slice(8);
    case 'yearly': return date.slice(5) === e.date.slice(5);
    default: return date === e.date || (!!e.end && date <= e.end);
  }
}
export const eventsOn = (date: string) => events().filter((e) => occursOn(e, date)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));

const nth = (y: number, m: number, wd: number, n: number) => {
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  return addDays(first, ((wd - weekday(first) + 7) % 7) + (n - 1) * 7);
};
/** US federal holidays, on the day itself. */
export const HOLIDAYS: Record<string, string> = {
  '2027-01-01': 'New Year’s Day', [nth(2027, 1, 1, 3)]: 'Martin Luther King Jr. Day', [nth(2027, 2, 1, 3)]: 'Presidents’ Day',
  [nth(2027, 5, 1, 5)]: 'Memorial Day', '2027-06-19': 'Juneteenth', '2027-07-04': 'Independence Day',
  [nth(2027, 9, 1, 1)]: 'Labor Day', [nth(2027, 10, 1, 2)]: 'Columbus / Indigenous Peoples’ Day', '2027-11-11': 'Veterans Day',
  [nth(2027, 11, 4, 4)]: 'Thanksgiving', '2027-12-25': 'Christmas Day', '2027-12-31': 'Open your letter',
};

// ---- a light check for patient details

export function patientHint(t: string): boolean {
  return /\b(MRN|DOB|SSN)\b|\b\d{3}-\d{2}-\d{4}\b|\bdate of birth\b|\b(?:Mr|Mrs|Ms)\.? [A-Z][a-z]+|\bpatient,? (?:named )?[A-Z][a-z]+ [A-Z][a-z]+/.test(t);
}
