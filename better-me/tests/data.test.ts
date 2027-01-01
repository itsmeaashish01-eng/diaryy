import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '../shared/time.ts';
import { DEEP, deepFor, DEFAULT_HABITS } from '../src/lib/content.ts';
import { createDataKey, fromPassword, fromRecovery, newRecoveryCode, openJson, opaqueId, rewrap, sealJson, unwrap } from '../src/lib/crypto.ts';
import * as D from '../src/lib/domain.ts';
import * as S from '../src/lib/stats.ts';
import { absorb, acknowledge, add, allDocs, field, getDoc, mergeFields, openStore, put, remove, row, rows, wipe } from '../src/lib/store.ts';

beforeAll(openStore);
beforeEach(wipe);

describe('encryption', () => {
  it('opens with the password or the recovery code, and nothing else', async () => {
    const code = newRecoveryCode();
    const [p, r, bad] = await Promise.all([fromPassword('correct horse', 'salt', 1000), fromRecovery(code), fromPassword('wrong', 'salt', 1000)]);
    const d = await createDataKey([p.wrapKey, r.wrapKey]);
    const sealed = await sealJson(d.keys, { secret: 'नमस्ते 🌿' });
    expect(sealed).not.toContain('secret');
    expect(await openJson(await unwrap(d.wrapped[0]!, p.wrapKey), sealed)).toEqual({ secret: 'नमस्ते 🌿' });
    const again = await fromRecovery(code.toLowerCase().replace(/-/g, ' '));
    expect(await openJson(await unwrap(d.wrapped[1]!, again.wrapKey), sealed)).toEqual({ secret: 'नमस्ते 🌿' });
    await expect(unwrap(d.wrapped[0]!, bad.wrapKey)).rejects.toThrow();
    const moved = await rewrap(d.wrapped[1]!, r.wrapKey, bad.wrapKey);
    expect(await openJson(await unwrap(moved.wrapped, bad.wrapKey), sealed)).toBeTruthy();
    expect(await opaqueId(d.keys, 'day:2027-01-01')).toBe(await opaqueId(moved.keys, 'day:2027-01-01'));
    expect(p.authKey).not.toBe(bad.authKey);
  });
});

describe('store', () => {
  it('merges two devices field by field, in either order', () => {
    const a = { x: ['phone', 5], h: [1, 9] } as any, b = { x: ['mac', 7], y: ['only mac', 1] } as any;
    expect(mergeFields(a, b)).toEqual({ x: ['mac', 7], h: [1, 9], y: ['only mac', 1] });
    const t1 = { x: ['a', 5] } as any, t2 = { x: ['b', 5] } as any;
    expect(mergeFields(t1, t2)).toEqual(mergeFields(t2, t1));
  });
  it('keeps an edit made while the previous one was in flight', async () => {
    await put('day:2027-01-01', { a: 1 });
    const sent = getDoc('day:2027-01-01')!;
    await put('day:2027-01-01', { a: 2 });
    await acknowledge(sent, 1);
    expect(getDoc('day:2027-01-01')).toMatchObject({ rev: 1, dirty: true });
    await acknowledge(getDoc('day:2027-01-01')!, 2);
    expect(getDoc('day:2027-01-01')!.dirty).toBe(false);
  });
  it('survives being closed and reopened', async () => {
    await put('day:2027-01-01', { 'm.goal': 'begin' });
    await openStore();
    expect(field('day:2027-01-01', 'm.goal')).toBe('begin');
  });
  it('restoring an old backup never overwrites newer writing', async () => {
    await put('day:2027-01-01', { g: 'old' });
    const backup = allDocs().map((d) => ({ id: d.id, f: { ...d.f }, rev: 0 }));
    await put('day:2027-01-01', { g: 'new' });
    await absorb(backup);
    expect(field('day:2027-01-01', 'g')).toBe('new');
    await wipe(); await absorb(backup);
    expect(getDoc('day:2027-01-01')).toMatchObject({ dirty: true, rev: 0 });
  });
  it('hides deleted records but remembers the deletion', async () => {
    const id = add('note:', { date: '2027-01-01', text: 'x' });
    await remove(id);
    expect(rows('note:')).toHaveLength(0);
    expect(row(id)).toBeUndefined();
    expect(getDoc(id)!.f._del![0]).toBe(true);
  });
});

describe('days', () => {
  const t = () => D.today();
  const set = (date: string, v: any) => put(D.dayId(date), v);
  it('has every habit that was asked for, and 5 to 8 core ones', () => {
    expect(DEFAULT_HABITS).toHaveLength(37);
    const core = DEFAULT_HABITS.filter((h) => h.core).length;
    expect(core).toBeGreaterThanOrEqual(5); expect(core).toBeLessThanOrEqual(8);
    expect(new Set(DEFAULT_HABITS.map((h) => h.id)).size).toBe(37);
  });
  it('asks less of hard days', async () => {
    const d = '2027-03-02';
    expect(D.targetFor(d)).toBe(6);
    await set(d, { type: 'oncall' });
    expect([D.targetFor(d), D.readTarget(d)]).toEqual([3, 15]);
    await set(d, { type: 'postcall' });
    expect([D.targetFor(d), D.readTarget(d)]).toEqual([2, 0]);
  });
  it('counts what it can see, and lets a tick overrule it', async () => {
    add('read:', { date: t(), minutes: 20, kind: 'book', title: 'B' });
    expect(D.habitValue('read', t())).toBe(0.5);
    add('read:', { date: t(), minutes: 25, kind: 'book', title: 'B' });
    expect(D.habitValue('read', t())).toBe(1);
    expect(D.doneReminders(t())).toContain('reading');
    await set(t(), { 'h:read': 0 });
    expect(D.habitValue('read', t())).toBe(0);
  });
  it('holds a streak through rest, and restarts without losing the longest', async () => {
    const d = (n: number) => addDays(t(), -n);
    for (const n of [9, 8, 7, 6]) await set(d(n), { 'e.done': true });
    await set(d(5), { bad: true });
    await set(d(4), { 'e.done': true });
    for (const n of [2, 1]) await set(d(n), { 'e.done': true }); // day 3 was missed
    expect(D.streaks()).toMatchObject({ current: 2, longest: 5 });
    await set(t(), { 'e.done': true });
    expect(D.streaks().current).toBe(3);
  });
  it('never repeats a deep question two nights running, and uses them all', () => {
    const seen = new Set<string>();
    for (let n = 1; n < 40; n++) {
      const a = deepFor(n).map((q) => q.id), b = deepFor(n + 1).map((q) => q.id);
      expect(a.filter((x) => b.includes(x))).toEqual([]);
      a.forEach((x) => seen.add(x));
    }
    expect(seen.size).toBe(DEEP.length);
  });
  it('repeats planner events on the right dates', async () => {
    const e = (o: any) => ({ id: 'event:1', date: '2027-01-04', ...o });
    expect(D.occursOn(e({ repeat: 'weekly' }), '2027-12-27')).toBe(true);
    expect(D.occursOn(e({ repeat: 'weekly', until: '2027-02-01' }), '2027-02-08')).toBe(false);
    expect(D.occursOn(e({ end: '2027-01-06' }), '2027-01-06')).toBe(true);
    expect(D.occursOn(e({}), '2027-01-05')).toBe(false);
    expect(D.HOLIDAYS).toMatchObject({ '2027-05-31': 'Memorial Day', '2027-11-25': 'Thanksgiving', '2027-09-06': 'Labor Day', '2027-01-18': 'Martin Luther King Jr. Day' });
  });
  it('spots patient details without flagging ordinary writing', () => {
    for (const s of ['MRN 4432211', 'Saw Mrs. Alvarez again', 'patient John Smith', 'dob 1/2/60'.toUpperCase()]) expect(D.patientHint(s)).toBe(true);
    for (const s of ['A patient thanked me today', 'I was patient with everyone', 'May was hard']) expect(D.patientHint(s)).toBe(false);
  });
});

describe('analysis', () => {
  it('only makes an observation when there is enough to go on', async () => {
    const t = D.today(), days = Array.from({ length: 20 }, (_, i) => addDays(t, -i));
    for (const [i, d] of days.slice(0, 10).entries()) await put(D.dayId(d), { mood: i % 2 ? 4 : 2, 'h:exercise': i % 2 });
    expect(S.observations(days)).toEqual([]);
    for (const [i, d] of days.entries()) await put(D.dayId(d), { mood: i % 2 ? 4 : 2, 'h:exercise': i % 2 });
    expect(S.observations(days)[0]!.text).toBe('Your mood was higher on days with “Exercise or walk for 30 minutes”.');
  });
  it('writes the week from what was actually entered', async () => {
    const t = D.today(), w = D.weekStart(t);
    await put(D.dayId(t), { 'e.done': true, 'e.best': 'Coffee with my sister', goalDone: 'yes', 'm.goal': 'x' });
    add('read:', { date: t, minutes: 90, kind: 'book', title: 'Aequanimitas', finished: true });
    const text = S.weeklySummary(w).join(' ');
    expect(text).toContain('Coffee with my sister');
    expect(text).toContain('read for 1.5 h');
    expect(text).toContain('1 main goal');
    expect(S.summarize(S.spanOf('week', t)).books).toEqual(['Aequanimitas']);
  });
  it('finds themes people return to', () => {
    expect(S.themes(['Long clinic day', 'The clinic ran late', 'Ran by the harbor', 'Harbor again, clinic again'])).toEqual([{ word: 'clinic', count: 3 }, { word: 'harbor', count: 2 }, { word: 'ran', count: 2 }]);
  });
  it('copes with an empty year', () => {
    expect(S.yearReview().sum.days).toBeLessThanOrEqual(1);
    expect(S.monthlyReport('2027-01').suggestions.length).toBeGreaterThan(0);
  });
});
