// Getting your data out, and back in. All of it happens on the device.

import { addDays, range, weekday } from '../../shared/time.ts';
import { ALL_EVENING, DAY_TYPES, type DayType } from './content.ts';
import { day, dayType, END, habits, habitValue, mood, overnight, readMinutes, reminders, START, today } from './domain.ts';
import { reviewAnswers } from './stats.ts';
import { CLAUDE, capability } from './claude.ts';
import { absorb, allDocs, field, rows, type Fields } from './store.ts';

/** The share sheet on a phone, a download elsewhere. */
export async function save(name: string, type: string, data: string | Blob): Promise<boolean> {
  if (CLAUDE) {
    const d = await capability('downloads');
    if (!d) throw new Error('Saving files isn’t available here. Open this page in the Claude app or at claude.ai.');
    try { await d.save({ filename: name, data }); return true; } catch (e) {
      if ((e as { code?: string }).code === 'declined') return false;
      throw new Error('The file couldn’t be saved. Try again in a moment, or from a computer.');
    }
  }
  const file = new File([data], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export const backup = () => JSON.stringify({ app: 'better-me', format: 1, exported: new Date().toISOString(), records: allDocs().map(({ id, f }) => ({ id, f })) }, null, 1);

export async function restoreBackup(text: string): Promise<number> {
  let b: any;
  try { b = JSON.parse(text); } catch { throw new Error('That file isn’t a Better Me backup.'); }
  if (b?.app !== 'better-me' || b.format !== 1 || !Array.isArray(b.records)) throw new Error('That file isn’t a Better Me backup.');
  const ok = b.records.filter((r: any) => typeof r?.id === 'string' && /^[a-z]+(:|$)/.test(r.id) && r.f && typeof r.f === 'object'
    && Object.values(r.f as Fields).every((v) => Array.isArray(v) && v.length === 2 && Number.isFinite(v[1]) && v[1] <= Date.now() + 86_400_000));
  if (ok.length !== b.records.length) throw new Error('Some records in that file are damaged, so nothing was changed.');
  await absorb(ok.map((r: any) => ({ id: r.id, f: r.f, rev: 0 })));
  return ok.length;
}

/** Quotes are doubled, and a leading = + - @ is defused so a spreadsheet won't run it. */
const cell = (v: unknown) => { let t = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(t) && Number.isNaN(Number(t))) t = "'" + t; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const csv = (r: unknown[][]) => '\uFEFF' + r.map((x) => x.map(cell).join(',')).join('\r\n');

const loggedDays = () => { const d = [...new Set([...rows('day:').map((r) => r.id.slice(4)), ...['read:', 'pod:', 'note:'].flatMap((p) => rows(p).map((r) => r.date as string))])].filter((x) => x <= today()).sort(); return d.length ? range(d[0]!, d.at(-1)!) : []; };

export const habitsCsv = () => csv([['Date', 'Day type', 'Mood (1-5)', 'Sleep (h)', 'Reading (min)', ...habits().map((h) => h.name)], ...loggedDays().map((d) => [d, DAY_TYPES[dayType(d)].name, mood(d), field('day:' + d, 'm.sleep'), readMinutes(d), ...habits().map((h) => habitValue(h.id, d))])]);

const LABELS: [string, string][] = [['m.goal', 'Main goal'], ['m.forward', 'Looking forward to'], ['m.grateful', 'Grateful for'], ['m.self', 'For myself'], ['m.other', 'For someone else'], ...ALL_EVENING.map((q) => ['e.' + q.id, q.q] as [string, string]), ['free', 'Written freely']];
export const dayAnswers = (d: string) => {
  const r = day(d), out: { q: string; a: string }[] = [];
  for (const [k, q] of LABELS) { const v = k === 'e.goal' ? r.goalDone : r[k]; if (v != null && String(v).trim()) out.push({ q, a: String(v) }); if (k === 'm.goal') { const t = ((r['m.three'] as string[]) ?? []).filter((x) => x?.trim()); if (t.length) out.push({ q: 'Three things', a: t.join('; ') }); } }
  return out;
};
export const journalCsv = () => csv([['Date', 'Kind', 'Prompt', 'Entry'],
  ...loggedDays().flatMap((d) => dayAnswers(d).map((x) => [d, 'Day', x.q, x.a])),
  ...rows('read:').map((r) => [r.date, 'Reading', `${r.title || 'Untitled'} (${r.minutes} min)`, r.learned]),
  ...rows('pod:').map((r) => [r.date, 'Podcast', [r.show, r.episode].filter(Boolean).join(': '), r.learned]),
  ...rows('note:').map((r) => [r.date, r.kind, r.title, r.text]),
  ...rows('week:').flatMap((r) => reviewAnswers(r.id.slice(5)).map((x) => [r.id.slice(5), 'Weekly review', x.q, x.a]))]);

/**
 * The daily reminders as repeating calendar alerts, for the edition inside
 * Claude, which can't send notifications. The phone's own calendar can, and
 * snoozes them too. It can't know what you've already finished.
 */
export function remindersIcs() {
  const d8 = (d: string) => d.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, ' ');
  const start = today() > START ? today() : START, out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Better Me//EN', 'CALSCALE:GREGORIAN'];
  for (const r of reminders().filter((x) => x.enabled)) {
    const first = range(start, addDays(start, 6)).find((d) => !r.days || r.days.includes(weekday(d)))!;
    out.push('BEGIN:VEVENT', `UID:reminder-${r.id}@better-me`, `DTSTAMP:${stamp}`, `DTSTART:${d8(first)}T${r.time.replace(':', '')}00`, 'DURATION:PT5M',
      `RRULE:FREQ=${r.days && r.days.length < 7 ? 'WEEKLY;BYDAY=' + r.days.map((x) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][x]).join(',') : 'DAILY'};UNTIL=${d8(END)}T235959`,
      `SUMMARY:${esc(r.body || r.title)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(r.body || r.title)}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT');
  }
  return [...out, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

/** The planner as a standard calendar file: call, leave and events. */
export function icsFile() {
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const d8 = (d: string) => d.replace(/-/g, ''), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = (uid: string, lines: string[]) => ['BEGIN:VEVENT', `UID:${uid}@better-me`, `DTSTAMP:${stamp}`, ...lines, 'END:VEVENT'];
  const fold = (l: string) => { const b = [...l]; let out = '', n = 0; for (const c of b) { const w = new TextEncoder().encode(c).length; if (n + w > 73) { out += '\r\n '; n = 1; } out += c; n += w; } return out; };
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Better Me//EN', 'CALSCALE:GREGORIAN'];
  for (const d of range(START, END)) {
    const t = field<DayType>('day:' + d, 'type');
    if (t && t !== 'work' && t !== 'weekend') out.push(...ev('type-' + d, [`DTSTART;VALUE=DATE:${d8(d)}`, `DTEND;VALUE=DATE:${d8(addDays(d, 1))}`, `SUMMARY:${DAY_TYPES[t].name}${overnight(d) ? ' (overnight)' : ''}`, 'TRANSP:TRANSPARENT']));
  }
  for (const e of rows('event:')) {
    const until = (e.until || END) as string;
    out.push(...ev(e.id.slice(6), [
      // Floating time: 3 p.m. means 3 p.m. wherever the calendar is.
      ...(e.time ? [`DTSTART:${d8(e.date)}T${e.time.replace(':', '')}00`, 'DURATION:PT1H'] : [`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(!e.repeat && e.end ? e.end : e.date, 1))}`]),
      ...(e.repeat ? [`RRULE:FREQ=${e.repeat.toUpperCase()};UNTIL=${d8(until)}${e.time ? 'T235959' : ''}`] : []),
      `SUMMARY:${esc(e.title || 'Untitled')}`, ...(e.notes ? [`DESCRIPTION:${esc(e.notes)}`] : []),
    ]));
  }
  return [...out, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
