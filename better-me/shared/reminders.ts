// Decides which reminders are due. Pure, so the Worker, the app's "next up"
// list and the tests all run exactly the same rules.

import { addDays, toMin, wallClock, wallToUtc, weekday } from './time.ts';

export interface Reminder {
  id: string;
  time: string;            // 'HH:MM' on a normal day
  title: string;
  body: string;
  enabled: boolean;
  days?: number[];         // weekdays; absent means every day
}

export interface DayOverride {
  shift?: number;          // minutes later than usual, for an overnight shift
  skip?: string[];         // reminders that don't fit this kind of day
}

/** Everything the server knows about the user's day. No journal text. */
export interface ReminderState {
  tz: string;
  dayStart: number;        // the minute a new diary day begins (04:00)
  quiet: { on: boolean; from: string; to: string };
  maxPerDay: number;
  reminders: Reminder[];
  overrides: Record<string, DayOverride>;
  done: Record<string, string[]>;
  events: { id: string; date: string; min: number }[];
}

export interface Due {
  key: string;             // reminder@date
  id: string;
  date: string;
  at: number;
  title: string;
  body: string;
}

export const WINDOW_MS = 45 * 60_000; // how late a reminder may still arrive
export const GAP_MS = 10 * 60_000;    // breathing room between two of them
export const EVENT_LEAD = 15;

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 'morning', time: '07:00', title: 'Good morning, {name}.', body: 'What will make today meaningful?', enabled: true },
  { id: 'noon', time: '12:00', title: 'A moment for you', body: 'Have you eaten and taken care of yourself?', enabled: true },
  { id: 'goal', time: '17:00', title: 'Checking in', body: 'How is your main goal going?', enabled: true },
  { id: 'reading', time: '19:00', title: 'A few quiet pages', body: 'Have you completed your 45 minutes of reading?', enabled: true },
  { id: 'podcast', time: '20:30', title: 'Something to listen to', body: 'Have you finished your podcast?', enabled: true },
  { id: 'evening', time: '21:30', title: 'Hey {name}, how was your day?', body: 'Let’s take two minutes to reflect.', enabled: true },
  { id: 'night', time: '22:30', title: 'Time to unwind', body: 'Brush, floss, unwind, and prepare for tomorrow.', enabled: true },
  { id: 'weekly', time: '18:30', title: 'Your Sunday review', body: 'Look back on the week, and choose three priorities for the next.', enabled: true, days: [0] },
];

/** Minutes from a diary day's midnight; before dayStart means after midnight. */
const dayMinute = (time: string, dayStart: number) => {
  const m = toMin(time);
  return m < dayStart ? m + 1440 : m;
};

export function inQuiet(min: number, q: ReminderState['quiet']): boolean {
  if (!q.on) return false;
  const m = ((min % 1440) + 1440) % 1440;
  const from = toMin(q.from), to = toMin(q.to);
  if (from === to) return false;
  return from < to ? m >= from && m < to : m >= from || m < to;
}

/** When a diary day ends: later than usual after an overnight shift. */
export const dayEnd = (s: Pick<ReminderState, 'dayStart' | 'overrides'>, date: string) =>
  1440 + s.dayStart + (s.overrides[date]?.shift ?? 0);

/** The diary day in progress. At 6 a.m. on a night shift, it is still yesterday. */
export function diaryDate(s: Pick<ReminderState, 'tz' | 'dayStart' | 'overrides'>, now: number): string {
  const w = wallClock(now, s.tz);
  const y = addDays(w.date, -1);
  return w.min + 1440 < dayEnd(s, y) ? y : w.date;
}

/** Every reminder belonging to one diary day, in order, done or not. */
export function planDay(s: ReminderState, date: string): Due[] {
  const o = s.overrides[date] ?? {};
  const shift = o.shift ?? 0;
  const prevEnd = dayEnd(s, addDays(date, -1)) - 1440;
  const out: Due[] = [];
  for (const r of s.reminders) {
    if (!r.enabled || o.skip?.includes(r.id)) continue;
    if (r.days && !r.days.includes(weekday(date))) continue;
    const usual = dayMinute(r.time, s.dayStart);
    // Quiet hours are judged on the usual clock, so they travel with a shift.
    if (inQuiet(usual, s.quiet)) continue;
    let min = usual + shift;
    if (min < prevEnd) {
      // Still inside last night's shift. Hold the morning question until
      // that day is over; the rest would only pile up, so let them go.
      if (r.id !== 'morning') continue;
      min = prevEnd;
    }
    out.push({ key: `${r.id}@${date}`, id: r.id, date, at: wallToUtc(date, min, s.tz), title: r.title, body: r.body });
  }
  for (const e of s.events) {
    if (e.date !== date) continue;
    out.push({
      key: `event-${e.id}@${date}`, id: `event-${e.id}`, date,
      at: wallToUtc(date, e.min - EVENT_LEAD, s.tz),
      title: 'Coming up in 15 minutes', body: 'Open your planner for the details.',
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

export const isDone = (s: ReminderState, id: string, date: string) => !!s.done[date]?.includes(id);

/**
 * The one reminder to send now, or null. At most one per call: if several
 * are waiting they come out GAP_MS apart, and any that outstay the window
 * are dropped instead of arriving in a pile.
 */
export function nextDue(
  s: ReminderState, now: number, sent: Set<string>, lastSent: number, sentToday: number,
): Due | null {
  const today = wallClock(now, s.tz).date;
  for (const date of [addDays(today, -1), today, addDays(today, 1)]) {
    for (const d of planDay(s, date)) {
      if (now < d.at || now >= d.at + WINDOW_MS) continue;
      if (sent.has(d.key) || isDone(s, d.id, d.date)) continue;
      if (d.id.startsWith('event-')) return d; // the user asked for this exact time
      if (sentToday >= s.maxPerDay || now - lastSent < GAP_MS) continue;
      return d;
    }
  }
  return null;
}

/** Trust nothing from the network, even from ourselves. */
export function cleanState(x: any): ReminderState | null {
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const time = (v: unknown, d: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
  const date = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v);
  if (!x || typeof x !== 'object' || !Array.isArray(x.reminders)) return null;
  const entries = (o: any) => Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => date(k)).slice(0, 120);
  return {
    tz: str(x.tz, 64),
    dayStart: Math.min(720, Math.max(0, Number(x.dayStart) || 0)),
    quiet: { on: !!x.quiet?.on, from: time(x.quiet?.from, '23:00'), to: time(x.quiet?.to, '06:30') },
    maxPerDay: Math.min(20, Math.max(1, Number(x.maxPerDay) || 8)),
    reminders: x.reminders.slice(0, 30).map((r: any) => ({
      id: str(r?.id, 40), time: time(r?.time, '12:00'), title: str(r?.title, 120), body: str(r?.body, 200), enabled: !!r?.enabled,
      ...(Array.isArray(r?.days) ? { days: r.days.filter((d: unknown) => Number.isInteger(d)).slice(0, 7) } : {}),
    })),
    overrides: Object.fromEntries(entries(x.overrides).map(([k, v]: [string, any]) => [k, {
      shift: Math.min(1200, Math.max(0, Number(v?.shift) || 0)),
      skip: Array.isArray(v?.skip) ? v.skip.slice(0, 30).map((i: unknown) => str(i, 40)) : [],
    }])),
    done: Object.fromEntries(entries(x.done).map(([k, v]: [string, any]) => [k, Array.isArray(v) ? v.slice(0, 40).map((i) => str(i, 60)) : []])),
    events: (Array.isArray(x.events) ? x.events : []).slice(0, 200)
      .filter((e: any) => date(str(e?.date, 10)) && Number.isInteger(e?.min))
      .map((e: any) => ({ id: str(e.id, 40), date: e.date, min: e.min })),
  };
}
