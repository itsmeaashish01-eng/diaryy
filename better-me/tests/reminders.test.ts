import { describe, expect, it } from 'vitest';
import { cleanState, DEFAULT_REMINDERS, diaryDate, GAP_MS, inQuiet, nextDue, planDay, WINDOW_MS, type ReminderState } from '../shared/reminders.ts';
import { addDays, addMonths, wallClock, wallToUtc } from '../shared/time.ts';

const NY = 'America/New_York';
const state = (o: Partial<ReminderState> = {}): ReminderState => ({
  tz: NY, dayStart: 240, quiet: { on: true, from: '23:00', to: '06:30' }, maxPerDay: 8,
  reminders: DEFAULT_REMINDERS, overrides: {}, done: {}, events: [], ...o,
});
/** Plays the scheduler minute by minute, as the Worker would. */
function simulate(s: ReminderState, from: number, hours: number) {
  const sent = new Set<string>(), log: { key: string; wall: string }[] = [];
  let last = 0; const perDay: Record<string, number> = {};
  for (let t = from; t < from + hours * 3_600_000; t += 60_000) {
    const w = wallClock(t, s.tz);
    const d = nextDue(s, t, sent, last, perDay[w.date] ?? 0);
    if (!d) continue;
    sent.add(d.key); last = t; perDay[w.date] = (perDay[w.date] ?? 0) + 1;
    log.push({ key: d.key, wall: `${w.date} ${String(Math.floor(w.min / 60)).padStart(2, '0')}:${String(w.min % 60).padStart(2, '0')}` });
  }
  return log;
}

describe('time', () => {
  it('handles both clock changes of 2027 in New York', () => {
    // 14 March: 02:30 doesn't exist, and 7 a.m. is an hour sooner.
    expect(new Date(wallToUtc('2027-03-13', 420, NY)).toISOString()).toBe('2027-03-13T12:00:00.000Z');
    expect(new Date(wallToUtc('2027-03-14', 420, NY)).toISOString()).toBe('2027-03-14T11:00:00.000Z');
    expect(wallClock(wallToUtc('2027-03-14', 150, NY), NY)).toEqual({ date: '2027-03-14', min: 210 });
    // 7 November: 01:30 happens twice; take the first.
    expect(new Date(wallToUtc('2027-11-07', 90, NY)).toISOString()).toBe('2027-11-07T05:30:00.000Z');
    expect(new Date(wallToUtc('2027-11-07', 420, NY)).toISOString()).toBe('2027-11-07T12:00:00.000Z');
  });
  it('round-trips every hour of the year in awkward zones', () => {
    for (const tz of [NY, 'Asia/Kathmandu', 'Australia/Lord_Howe', 'Pacific/Apia', 'UTC'])
      for (let d = '2027-01-01'; d <= '2027-12-31'; d = addDays(d, 3))
        for (const m of [0, 420, 1290]) expect(wallClock(wallToUtc(d, m, tz), tz)).toEqual({ date: d, min: m });
  });
  it('clamps months', () => { expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); });
});

describe('reminders', () => {
  it('sends the seven defaults once each, at the right local time', () => {
    const log = simulate(state(), wallToUtc('2027-01-04', 0, NY), 24);
    expect(log.map((l) => l.wall.slice(11))).toEqual(['07:00', '12:00', '17:00', '19:00', '20:30', '21:30', '22:30']);
  });
  it('adds the weekly review on Sundays only', () => {
    const log = simulate(state(), wallToUtc('2027-01-01', 0, NY), 24 * 14);
    expect(log.filter((l) => l.key.startsWith('weekly')).map((l) => l.wall)).toEqual(['2027-01-03 18:30', '2027-01-10 18:30']);
  });
  it('keeps 7 a.m. at 7 a.m. across both clock changes', () => {
    for (const d of ['2027-03-13', '2027-11-06']) {
      const log = simulate(state(), wallToUtc(d, 0, NY), 24 * 3);
      expect(log.filter((l) => l.key.startsWith('morning')).map((l) => l.wall.slice(11))).toEqual(['07:00', '07:00', '07:00']);
    }
  });
  it('follows you to another time zone', () => {
    expect(simulate(state({ tz: 'Asia/Kathmandu' }), wallToUtc('2027-01-04', 0, 'Asia/Kathmandu'), 24)[0]!.wall).toBe('2027-01-04 07:00');
  });
  it('says nothing about what is already done, disabled or skipped', () => {
    const s = state({
      done: { '2027-01-04': ['reading', 'podcast'] }, overrides: { '2027-01-04': { skip: ['goal'] } },
      reminders: DEFAULT_REMINDERS.map((r) => (r.id === 'noon' ? { ...r, enabled: false } : r)),
    });
    expect(simulate(s, wallToUtc('2027-01-04', 0, NY), 24).map((l) => l.key.split('@')[0])).toEqual(['morning', 'evening', 'night']);
  });
  it('honours quiet hours, including across midnight', () => {
    const q = { on: true, from: '23:00', to: '06:30' };
    expect([inQuiet(1380, q), inQuiet(0, q), inQuiet(389, q), inQuiet(390, q), inQuiet(720, q)]).toEqual([true, true, true, false, false]);
    expect(simulate(state({ quiet: { on: true, from: '21:00', to: '08:00' } }), wallToUtc('2027-01-04', 0, NY), 24)).toHaveLength(4);
  });
  it('moves the whole day with an overnight shift, and lets you sleep after it', () => {
    const s = state({ overrides: { '2027-01-05': { shift: 540 }, '2027-01-06': { skip: ['goal', 'reading', 'podcast'] } } });
    const log = simulate(s, wallToUtc('2027-01-05', 0, NY), 48);
    expect(log.map((l) => [l.key, l.wall])).toEqual([
      ['morning@2027-01-05', '2027-01-05 16:00'], ['noon@2027-01-05', '2027-01-05 21:00'], ['goal@2027-01-05', '2027-01-06 02:00'],
      ['reading@2027-01-05', '2027-01-06 04:00'], ['podcast@2027-01-05', '2027-01-06 05:30'], ['evening@2027-01-05', '2027-01-06 06:30'],
      ['night@2027-01-05', '2027-01-06 07:30'],
      ['morning@2027-01-06', '2027-01-06 13:00'], ['evening@2027-01-06', '2027-01-06 21:30'], ['night@2027-01-06', '2027-01-06 22:30'],
    ]);
  });
  it('knows which diary day it is at 1 a.m. and after a night shift', () => {
    expect(diaryDate(state(), wallToUtc('2027-01-05', 60, NY))).toBe('2027-01-04');
    expect(diaryDate(state(), wallToUtc('2027-01-05', 300, NY))).toBe('2027-01-05');
    expect(diaryDate(state({ overrides: { '2027-01-04': { shift: 540 } } }), wallToUtc('2027-01-05', 400, NY))).toBe('2027-01-04');
  });
  it('spaces out, caps, and lets stale ones go', () => {
    const at = (id: string, time: string) => ({ id, time, title: id, body: '', enabled: true });
    const many = state({ reminders: [at('a', '09:00'), at('b', '09:00'), at('c', '09:00')] });
    expect(simulate(many, wallToUtc('2027-01-04', 0, NY), 24).map((l) => l.wall.slice(11))).toEqual(['09:00', '09:10', '09:20']);
    expect(simulate({ ...many, maxPerDay: 2 }, wallToUtc('2027-01-04', 0, NY), 24)).toHaveLength(2);
    const t = wallToUtc('2027-01-04', 540, NY);
    expect(nextDue(many, t + WINDOW_MS, new Set(), 0, 0)).toBeNull();
    expect(nextDue(many, t, new Set(), t - GAP_MS + 1, 0)).toBeNull();
  });
  it('sends planner alerts fifteen minutes ahead, with no title in them', () => {
    const d = planDay(state({ events: [{ id: 'x', date: '2027-01-04', min: 900 }] }), '2027-01-04').find((x) => x.id === 'event-x')!;
    expect(wallClock(d.at, NY).min).toBe(885);
    expect(d.title + d.body).not.toContain('x@');
  });
  it('sanitises whatever arrives', () => {
    expect(cleanState(null)).toBeNull();
    const c = cleanState({ tz: NY, reminders: [{ id: 'a', time: '99:99', title: 5 }], overrides: { bad: 1, '2027-01-01': { shift: 1e9 } } })!;
    expect(c.reminders[0]!.time).toBe('12:00');
    expect(c.overrides).toEqual({ '2027-01-01': { shift: 1200, skip: [] } });
  });
});
