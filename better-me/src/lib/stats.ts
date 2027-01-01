// Turns records into numbers, and numbers into plain sentences.
// Everything here runs on the device. No AI service is involved anywhere.

import { addDays, addMonths, diffDays, monthEnd, range } from '../../shared/time.ts';
import { DIMS, SELF_CARE, WEEKLY, type Dim } from './content.ts';
import { day, dayState, END, goalFor, habits, habitValue, mood, notes, pods, readMinutes, reads, scheduled, sleep, START, today, weekStart } from './domain.ts';
import { row, rows, type Row } from './store.ts';

export type Period = 'day' | 'week' | 'month' | 'year';
export interface Span { from: string; to: string }

export function spanOf(p: Period, date: string): Span {
  if (p === 'day') return { from: date, to: date };
  if (p === 'week') { const from = weekStart(date); return { from, to: addDays(from, 6) }; }
  if (p === 'month') return { from: date.slice(0, 7) + '-01', to: monthEnd(date) };
  return { from: date.slice(0, 4) + '-01-01', to: date.slice(0, 4) + '-12-31' };
}
export const shiftSpan = (p: Period, date: string, n: number) =>
  p === 'day' ? addDays(date, n) : p === 'week' ? addDays(date, 7 * n) : addMonths(date, p === 'month' ? n : 12 * n);

/** The days that count: not in the future, and not before you started. */
export function liveDays(s: Span): string[] {
  const t = today();
  const first = rows('day:').map((r) => r.id.slice(4)).sort()[0] ?? t;
  const from = s.from > first ? s.from : first, to = s.to < t ? s.to : t;
  return from > to ? [] : range(from, to);
}

/**
 * The habits you're actually working with: core ones, and any you did at
 * least once. Averaging in the thirty you never chose would make a good
 * week look like a bad one.
 */
const inUse = (days: string[]) => habits().filter((h) => !h.paused && (h.core || days.some((d) => habitValue(h.id, d) > 0)));

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const present = <T>(a: (T | null | undefined)[]) => a.filter((x): x is T => x != null);

/** Share of the days a habit was due on which it happened. Rest days don't count against it. */
export function consistency(id: string, days: string[]): { share: number; due: number; done: number } | null {
  let due = 0, done = 0;
  for (const d of days) {
    const v = habitValue(id, d);
    const planned = scheduled(d).some((h) => h.id === id);
    if (!v && (!planned || dayState(d) === 'rest')) continue;
    due++; done += v;
  }
  return due ? { share: done / due, due, done } : null;
}

export interface Summary {
  days: number; complete: number; rest: number; readMin: number; podcasts: number; books: string[]; exercise: number;
  mood: number | null; sleep: number | null; rating: number | null; selfCare: number | null;
  goalsSet: number; goalsDone: number; habitsDone: number; reflections: number; dims: Record<Dim, number | null>;
}
export function summarize(span: Span): Summary {
  const days = liveDays(span);
  const hs = inUse(days);
  const shareOf = (list: typeof hs) => {
    const c = present(list.map((h) => consistency(h.id, days)));
    const due = c.reduce((n, x) => n + x.due, 0);
    return due ? c.reduce((n, x) => n + x.done, 0) / due : null;
  };
  const ds = days.map(day);
  return {
    days: days.length,
    complete: days.filter((d) => dayState(d) === 'complete').length,
    rest: days.filter((d) => dayState(d) === 'rest').length,
    readMin: days.reduce((n, d) => n + readMinutes(d), 0),
    podcasts: days.reduce((n, d) => n + (pods().get(d) ?? []).filter((p) => p.completed !== false).length, 0),
    books: [...new Set(days.flatMap((d) => (reads().get(d) ?? []).filter((r) => r.finished && r.kind === 'book').map((r) => String(r.title || 'Untitled'))))],
    exercise: days.filter((d) => habitValue('exercise', d) > 0).length,
    mood: avg(present(days.map(mood))), sleep: avg(present(days.map(sleep))),
    rating: avg(present(ds.map((d) => d['e.rating'] as number | undefined))),
    selfCare: shareOf(hs.filter((h) => SELF_CARE.has(h.id))),
    goalsSet: days.filter((d) => goalFor(d)).length,
    goalsDone: ds.filter((d) => d.goalDone === 'yes').length,
    habitsDone: days.reduce((n, d) => n + hs.filter((h) => habitValue(h.id, d) === 1).length, 0),
    reflections: ds.filter((d) => d['e.done']).length,
    dims: Object.fromEntries(DIMS.map((dim) => [dim, shareOf(hs.filter((h) => h.dim === dim))])) as Record<Dim, number | null>,
  };
}

/** Ranked by consistency, among habits with enough days to say anything. */
export function rankHabits(span: Span, min = 3) {
  const days = liveDays(span);
  return inUse(days).map((h) => ({ h, c: consistency(h.id, days) }))
    .filter((x): x is { h: (typeof x)['h']; c: NonNullable<(typeof x)['c']> } => !!x.c && x.c.due >= min)
    .sort((a, b) => b.c.share - a.c.share);
}

// ---- observations

export interface Observation { id: string; text: string; diff: number; n: number }
/**
 * Average mood on days with a habit against days without. Needs two weeks
 * of moods, five days on each side and a gap worth mentioning; less than
 * that is noise, and noise read as advice is worse than nothing.
 */
export function observations(days: string[]): Observation[] {
  const withMood = days.filter((d) => mood(d) != null);
  if (withMood.length < 14) return [];
  const out: Observation[] = [];
  const compare = (id: string, name: (up: boolean) => string, test: (d: string) => boolean | null) => {
    const a: number[] = [], b: number[] = [];
    for (const d of withMood) { const t = test(d); if (t != null) (t ? a : b).push(mood(d)!); }
    if (a.length < 5 || b.length < 5) return;
    const diff = avg(a)! - avg(b)!;
    if (Math.abs(diff) >= 0.4) out.push({ id, diff, n: a.length + b.length, text: name(diff > 0) });
  };
  for (const h of habits()) compare(h.id, (up) => `Your mood was ${up ? 'higher' : 'lower'} on days with “${h.name}”.`, (d) => habitValue(h.id, d) >= 0.5);
  compare('sleep', (up) => `Your mood was ${up ? 'higher' : 'lower'} after seven or more hours of sleep.`, (d) => (sleep(d) == null ? null : sleep(d)! >= 7));
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 5);
}

// ---- words

const STOP = new Set(('a about after again all also am an and any are as at away back be because been before being better between both but by came can could day days did do does doing done down each even every feel feeling felt few for from get getting give go going good got great had has have having he her here him his how i if in into is it its just know last less let long finish finished like little lot made make many me more most much my myself need never new no not nothing now of off on one only or other our out over own people really right said same see she should since so some something still such take than that the their them then there these they thing things think this those three through time to today tomorrow too took two under until up us very want was way we well went were what when where which while who why will with without work worked would yes yet you your morning evening night don didn wasn isn couldn doesn hour hours minutes').split(' '));
export function themes(texts: string[], n = 8): { word: string; count: number }[] {
  const seen = new Map<string, number>();
  for (const t of texts) {
    // Once per entry: a theme is something you return to, not repeat.
    for (const w of new Set((t.toLowerCase().replace(/’/g, "'").match(/\p{L}[\p{L}\p{M}'-]{2,}/gu) ?? []).map((x) => x.replace(/'s$|'$/, '')))) {
      if (!STOP.has(w) && !w.includes("'")) seen.set(w, (seen.get(w) ?? 0) + 1);
    }
  }
  return [...seen].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([word, count]) => ({ word, count }));
}

const DAY_TEXT = ['m.goal', 'm.forward', 'm.grateful', 'm.self', 'm.other', 'e.best', 'e.learn', 'e.impact', 'e.proud', 'e.hard', 'e.better', 'e.future', 'e.becoming', 'e.forgive', 'e.improve', 'e.surprised', 'e.person', 'e.energy', 'e.body', 'e.letgo', 'free'];
export const textsIn = (span: Span) => liveDays(span).flatMap((d) => { const r = day(d); return DAY_TEXT.map((k) => r[k]).filter((x): x is string => typeof x === 'string' && !!x.trim()); });
const said = (days: string[], key: string) => days.map((d) => ({ date: d, text: String(day(d)[key] ?? '').trim() })).filter((x) => x.text);

export const hours = (min: number) => (min < 60 ? `${min} min` : `${(min / 60).toFixed(min % 60 ? 1 : 0)} h`);
const s = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const pct = (x: number | null) => (x == null ? '–' : Math.round(x * 100) + '%');

// ---- weekly summary

export function weeklySummary(start: string): string[] {
  const span = { from: start, to: addDays(start, 6) };
  const now = summarize(span), before = summarize({ from: addDays(start, -7), to: addDays(start, -1) });
  const days = liveDays(span), review = row('week:' + start) ?? {} as Row;
  if (!now.days) return ['Nothing is recorded for this week yet.'];
  const out: string[] = [];
  out.push(now.complete
    ? `You showed up on ${s(now.complete, 'day')} of ${now.days}${now.rest ? `, and took ${s(now.rest, 'day')} to rest` : ''}.`
    : now.rest ? `This was a week for resting, and you did: ${s(now.rest, 'day')}.` : 'A quiet week on the page. That happens, and the next one starts clean.');
  const did = [
    now.readMin && `read for ${hours(now.readMin)}`, now.podcasts && `finished ${s(now.podcasts, 'podcast')}`,
    now.exercise && `moved on ${s(now.exercise, 'day')}`, now.goalsDone && `completed ${s(now.goalsDone, 'main goal')}`,
  ].filter(Boolean) as string[];
  if (did.length) out.push(`You ${did.length > 1 ? did.slice(0, -1).join(', ') + ' and ' + did.at(-1) : did[0]}.`);
  if (before.days >= 4 && before.readMin && now.readMin > before.readMin * 1.2) out.push(`That’s more reading than the week before (${hours(before.readMin)}).`);
  if (now.mood != null && before.mood != null && Math.abs(now.mood - before.mood) >= 0.5) out.push(`Your mood ran ${now.mood > before.mood ? 'brighter' : 'heavier'} than last week.`);
  const top = rankHabits(span, 3).filter((x) => x.c.share >= 0.6).slice(0, 2);
  if (top.length) out.push(`Most dependable: ${top.map((x) => x.h.name.toLowerCase()).join(' and ')}.`);
  const best = said(days, 'e.best').at(-1);
  if (best) out.push(`A moment you wanted to keep: “${best.text}”`);
  const hard = said(days, 'e.hard');
  if (hard.length) out.push(`You named something hard on ${s(hard.length, 'day')}. Naming it counts.`);
  const t = themes(textsIn(span), 3);
  if (t.length) out.push(`On your mind: ${t.map((x) => x.word).join(', ')}.`);
  if (now.sleep != null && now.sleep < 6.5) out.push(`You averaged ${now.sleep.toFixed(1)} hours of sleep. If next week allows one early night, take it.`);
  const pri = ['p1', 'p2', 'p3'].map((k) => review[k]).filter(Boolean);
  if (pri.length) out.push(`Next week you chose: ${pri.join('; ')}.`);
  return out;
}

// ---- monthly report

export interface Report {
  month: string; now: Summary; before: Summary; best: ReturnType<typeof rankHabits>; hardest: ReturnType<typeof rankHabits>;
  achievements: string[]; reflections: { date: string; label: string; text: string }[]; themes: ReturnType<typeof themes>; suggestions: string[];
  observations: Observation[];
}
export function monthlyReport(month: string): Report {
  const span = spanOf('month', month + '-01'), prev = spanOf('month', addMonths(month + '-01', -1));
  const now = summarize(span), before = summarize(prev), days = liveDays(span);
  const ranked = rankHabits(span, 4);
  const best = ranked.filter((x) => x.c.share > 0).slice(0, 3);
  const hardest = ranked.filter((x) => x.h.core && !best.includes(x)).reverse().slice(0, 3);
  const a: string[] = [];
  if (now.complete) a.push(`${s(now.complete, 'day')} completed`);
  if (now.readMin) a.push(`${hours(now.readMin)} of reading`);
  for (const b of now.books) a.push(`Finished ${b}`);
  if (now.podcasts) a.push(`${s(now.podcasts, 'podcast')} finished`);
  if (now.goalsDone) a.push(`${now.goalsDone} of ${s(now.goalsSet, 'main goal')} done`);
  if (now.exercise) a.push(`${s(now.exercise, 'day')} of movement`);
  for (const n of rows('note:').filter((n) => n.kind === 'Milestone' && n.date >= span.from && n.date <= span.to)) a.push(n.title || n.text);

  const sug: string[] = [];
  const low = hardest[0];
  if (low && low.c.share < 0.5) sug.push(`“${low.h.name}” happened on about ${s(Math.round(low.c.done), 'day')} of ${low.c.due}. Try making it smaller, or schedule it for the two or three days it fits.`);
  if (now.sleep != null && now.sleep < 6.5) sug.push(`Sleep averaged ${now.sleep.toFixed(1)} hours. One protected early night a week is a realistic place to start.`);
  if (now.days >= 10 && now.reflections < now.days / 3) sug.push('Evenings are where the day gets lost. The two-minute reflection is enough; move its reminder if 9:30 is the wrong time.');
  const thin = DIMS.filter((d) => now.dims[d] != null).sort((x, y) => now.dims[x]! - now.dims[y]!)[0];
  if (thin && now.dims[thin]! < 0.4) sug.push(`${thin} had the least room this month. Choose one small habit there and make it a core one.`);
  if (best[0] && best[0].c.share >= 0.7) sug.push(`“${best[0].h.name}” is steady. Attach something new to it, rather than starting from nothing.`);
  if (!sug.length) sug.push('Keep the same plan for another month. Steady is a result.');

  const label: [string, string][] = [['e.best', 'Best part'], ['e.proud', 'Proud of'], ['e.impact', 'Made a difference'], ['e.hard', 'Difficult'], ['e.learn', 'Learned']];
  const reflections = label.flatMap(([k, l]) => said(days, k).sort((x, y) => y.text.length - x.text.length).slice(0, 2).map((x) => ({ ...x, label: l })))
    .sort((x, y) => x.date.localeCompare(y.date));
  return { month, now, before, best, hardest, achievements: a, reflections, themes: themes(textsIn(span)), suggestions: sug.slice(0, 4), observations: observations(days) };
}

// ---- year in review

const spread = <T,>(a: T[], n: number) => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor((i * (a.length - 1)) / (n - 1))]!));

export function yearReview() {
  const span = { from: START, to: END }, days = liveDays(span);
  const inYear = (r: Row) => r.date >= START && r.date <= END;
  const sum = summarize(span);
  const goals = days.map((d) => ({ date: d, text: goalFor(d) })).filter((x) => x.text);
  const focus = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`)
    .map((m) => ({ month: m, text: String(row('focus:' + m)?.text ?? '').trim() })).filter((x) => x.text);
  const knowledge = knowledgeEntries().filter((k) => k.date >= START && k.date <= END && k.text.trim()).reverse();
  const top = days.filter((d) => day(d)['e.best']).sort((a, b) => (Number(day(b)['e.rating']) || 0) - (Number(day(a)['e.rating']) || 0)).slice(0, 8).sort();
  return {
    sum, books: sum.books, podcasts: rows('pod:').filter((p) => inYear(p) && p.completed !== false),
    knowledgeCount: knowledge.length, knowledge: spread(knowledge, 10),
    milestones: rows('note:').filter((n) => n.kind === 'Milestone' && inYear(n)).sort((a, b) => a.date.localeCompare(b.date)),
    memories: top.map((d) => ({ date: d, text: String(day(d)['e.best']) })),
    challenges: spread(said(days, 'e.hard'), 8), proud: spread(said(days, 'e.proud'), 6),
    goalStory: focus.length >= 2 ? focus.map((f) => ({ when: f.month, text: f.text })) : spread(goals, 6).map((g) => ({ when: g.date, text: g.text })),
    entries: spread(said(days, 'free').concat(said(days, 'e.becoming')).sort((a, b) => a.date.localeCompare(b.date)), 8),
    themes: themes(textsIn(span), 12),
    months: Array.from({ length: 12 }, (_, i) => summarize(spanOf('month', `2027-${String(i + 1).padStart(2, '0')}-01`))),
  };
}

// ---- knowledge journal: everything learned, wherever it was written

export interface Knowledge { id: string; date: string; kind: string; title: string; text: string; source?: string }
export function knowledgeEntries(): Knowledge[] {
  const out: Knowledge[] = [];
  for (const l of reads().values()) for (const r of l) if (r.learned) out.push({ id: r.id, date: r.date, kind: 'Reading', title: r.title || 'Reading', text: r.learned });
  for (const l of pods().values()) for (const r of l) out.push({ id: r.id, date: r.date, kind: 'Podcast', title: [r.show, r.episode].filter(Boolean).join(': ') || 'Podcast', text: r.learned ?? '' });
  for (const l of notes().values()) for (const r of l) out.push({ id: r.id, date: r.date, kind: r.kind, title: r.title ?? '', text: r.text ?? '' });
  for (const d of rows('day:')) if (d['e.learn']) out.push({ id: d.id, date: d.id.slice(4), kind: 'Reflection', title: 'Learned today', text: d['e.learn'] });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const reviewAnswers = (start: string) => { const r = row('week:' + start); return WEEKLY.map((q) => ({ q: q.q, a: String(r?.[q.id] ?? '').trim() })).filter((x) => x.a); };
export const daysLeft = () => Math.max(0, diffDays(today(), END));
