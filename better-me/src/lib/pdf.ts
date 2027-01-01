// PDFs, laid out by hand and made on the device. Loaded only when asked for.

import interUrl from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?url';
import loraItalicUrl from '@expo-google-fonts/lora/400Regular_Italic/Lora_400Regular_Italic.ttf?url';
import loraUrl from '@expo-google-fonts/lora/500Medium/Lora_500Medium.ttf?url';
import { jsPDF } from 'jspdf';
import { DIMS, FUTURE } from './content.ts';
import { day, END, habitRing, mood, settings, today, YEAR } from './domain.ts';
import { dayAnswers } from './files.ts';
import { hours, knowledgeEntries, liveDays, monthlyReport, pct, reviewAnswers, spanOf, yearReview } from './stats.ts';
import { row, rows } from './store.ts';

const fmt = (d: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const NAVY = '#14223c', CREAM = '#f7f1e5', GOLD = '#b88f45', SAGE = '#6c8f76', SOFT = '#5d6579', WELL = '#ece4d4';
const W = 148, H = 210, M = 18; // A5: the size of a journal

// Inside Claude the fonts are part of the page, and fetch() can't read data: addresses there.
const b64 = async (url: string) => { if (url.startsWith('data:')) return url.slice(url.indexOf(',') + 1); const r = await fetch(url); if (!r.ok) throw new Error('A font couldn’t be loaded. Try again in a moment.'); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

class Book {
  y = M; missing = false;
  private constructor(public d: jsPDF, public running: string) {}
  static async open(running: string) {
    const d = new jsPDF({ unit: 'mm', format: [W, H], compress: true });
    for (const [u, n] of [[loraUrl, 'Lora'], [loraItalicUrl, 'LoraI'], [interUrl, 'Inter']] as const) { d.addFileToVFS(n + '.ttf', await b64(u)); d.addFont(n + '.ttf', n, 'normal'); }
    return new Book(d, running);
  }
  /** The embedded fonts cover Latin, Greek-free text. Emoji and other scripts are marked, never silently dropped. */
  clean(t: string) {
    return t.normalize('NFC').replace(/\r/g, '').replace(/\t/g, ' ').replace(/[^\n\u0020-\u024F\u1E00-\u1EFF\u2010-\u2027\u2030-\u203A\u20AC\u2122\u2212]+/gu, (x) => { if (!x.replace(/[\u200B-\u200F\uFE0F\u2028\u2029\u00AD]/g, '').trim()) return ''; this.missing = true; return '[…]'; });
  }
  room(h: number) { if (this.y + h > H - M - 6) this.page(); }
  page() { this.d.addPage([W, H]); this.y = M + 4; }
  text(t: string, o: { font?: string; size?: number; color?: string; lead?: number; gap?: number; keep?: number } = {}) {
    const size = o.size ?? 10.5, lead = (o.lead ?? 1.5) * size * 0.3528;
    const style = () => { this.d.setFont(o.font ?? 'Inter', 'normal'); this.d.setFontSize(size); this.d.setTextColor(o.color ?? NAVY); };
    style();
    const lines = this.clean(t).split('\n').flatMap((l) => (l.trim() ? (this.d.splitTextToSize(l, W - 2 * M) as string[]) : ['']));
    if (o.keep) this.room(lead * Math.min(lines.length, 2) + o.keep);
    for (const l of lines) { this.room(lead); style(); this.d.text(l, M, this.y + size * 0.3528 * 0.85); this.y += lead; }
    this.y += o.gap ?? 2;
  }
  h1(t: string) { this.text(t, { font: 'Lora', size: 21, lead: 1.2, gap: 5, keep: 20 }); }
  h2(t: string) { this.y += 4; this.text(t, { font: 'Lora', size: 14.5, lead: 1.25, gap: 2.5, keep: 16 }); }
  small(t: string, gap = 1, keep = 0) { this.text(t, { size: 8.5, color: SOFT, lead: 1.4, gap, keep }); }
  quote(t: string, by: string) { this.text(t, { font: 'LoraI', size: 11.5, lead: 1.5, gap: 0.5, keep: 6 }); this.small(by, 4.5); }
  bar(name: string, share: number | null, note: string) {
    this.room(11); this.d.setFont('Inter', 'normal'); this.d.setFontSize(9.5); this.d.setTextColor(NAVY); this.d.text(this.clean(name), M, this.y + 3); this.d.setTextColor(SOFT); this.d.text(note, W - M, this.y + 3, { align: 'right' });
    this.d.setFillColor(WELL); this.d.roundedRect(M, this.y + 5, W - 2 * M, 1.8, 0.8, 0.8, 'F');
    if (share && share > 0.01) { this.d.setFillColor(SAGE); this.d.roundedRect(M, this.y + 5, Math.max(1.8, (W - 2 * M) * Math.min(1, share)), 1.8, 0.8, 0.8, 'F'); }
    this.y += 11;
  }
  stats(list: [string, string][]) {
    const cw = (W - 2 * M) / 2;
    for (let i = 0; i < list.length; i += 2) {
      this.room(17);
      list.slice(i, i + 2).forEach(([k, v], j) => { this.d.setFont('Lora', 'normal'); this.d.setFontSize(20); this.d.setTextColor(NAVY); this.d.text(v, M + j * cw, this.y + 7); this.d.setFont('Inter', 'normal'); this.d.setFontSize(8.5); this.d.setTextColor(SOFT); this.d.text(k, M + j * cw, this.y + 12); });
      this.y += 17;
    }
    this.y += 2;
  }
  line(points: (number | null)[], min: number, max: number, lo: string, hi: string) {
    const h = 30, w = W - 2 * M; this.room(h + 8);
    this.d.setDrawColor(WELL); this.d.setLineWidth(0.2); this.d.line(M, this.y, M + w, this.y); this.d.line(M, this.y + h, M + w, this.y + h);
    this.d.setFont('Inter', 'normal'); this.d.setFontSize(7.5); this.d.setTextColor(SOFT); this.d.text(hi, M, this.y - 1); this.d.text(lo, M, this.y + h + 3.5);
    this.d.setDrawColor(SAGE); this.d.setLineWidth(0.55);
    let p: [number, number] | null = null;
    points.forEach((v, i) => { if (v == null) return; const q: [number, number] = [M + (i / Math.max(1, points.length - 1)) * w, this.y + h * (1 - (v - min) / (max - min))]; if (p) this.d.line(p[0], p[1], q[0], q[1]); p = q; });
    this.y += h + 9;
  }
  cover(title: string, sub: string, line = '') {
    const d = this.d;
    d.setFillColor(NAVY); d.rect(0, 0, W, H, 'F');
    d.setFillColor('#d8b36a'); d.circle(W / 2, 96, 17, 'F'); d.setFillColor(NAVY); d.rect(0, 96, W, 30, 'F');
    d.setDrawColor(CREAM); d.setLineWidth(0.4); d.line(M, 96, W - M, 96); d.setDrawColor(SAGE); d.line(W / 2 - 26, 101, W / 2 + 26, 101);
    d.setFont('Lora', 'normal'); d.setTextColor(CREAM); d.setFontSize(29); d.text(d.splitTextToSize(title, W - 2 * M) as string[], W / 2, 126, { align: 'center' });
    d.setFont('Inter', 'normal'); d.setFontSize(10.5); d.text(this.clean(sub), W / 2, 146, { align: 'center' });
    if (line) { d.setFont('LoraI', 'normal'); d.setFontSize(11.5); d.text((d.splitTextToSize(this.clean(line), W - 2 * M - 10) as string[]).slice(0, 5), W / 2, 164, { align: 'center' }); }
    this.page();
  }
  done(hasCover = true): Blob {
    if (this.missing) { this.y += 4; this.small('Characters these fonts can’t draw, such as emoji, appear here as […]. They are intact in the app and in the JSON export.'); }
    const n = this.d.getNumberOfPages();
    for (let i = hasCover ? 2 : 1; i <= n; i++) { this.d.setPage(i); this.d.setFont('Inter', 'normal'); this.d.setFontSize(7.5); this.d.setTextColor(SOFT); this.d.text(this.running, M, H - 10); this.d.text(String(i), W - M, H - 10, { align: 'right' }); this.d.setDrawColor(GOLD); this.d.setLineWidth(0.15); this.d.line(M, H - 14, W - M, H - 14); }
    return this.d.output('blob');
  }
}

export async function monthPdf(month: string) {
  const name = fmt(month + '-01', { month: 'long', year: 'numeric' }), r = monthlyReport(month), b = await Book.open(`Better Me: ${name}`);
  b.cover(name, `A growth report for ${settings().name || 'you'}`);
  b.h1('What you did');
  b.stats([['Reading', hours(r.now.readMin)], ['Podcasts', String(r.now.podcasts)], ['Days completed', `${r.now.complete} of ${r.now.days}`], ['Goals done', `${r.now.goalsDone} of ${r.now.goalsSet}`], ['Exercise days', String(r.now.exercise)], ['Average sleep', r.now.sleep == null ? '–' : r.now.sleep.toFixed(1) + ' h']]);
  for (const a of r.achievements) if (!/^\d/.test(a)) b.text(a, { gap: 0.5 }); // the counts are already above
  b.h2('Five parts of a life');
  for (const d of DIMS) b.bar(d, r.now.dims[d], pct(r.now.dims[d]));
  const moods = liveDays(spanOf('month', month + '-01')).map(mood);
  if (moods.filter((x) => x != null).length > 1) { b.h2('Mood'); b.y += 2; b.line(moods, 1, 5, 'Heavy', 'Bright'); }
  if (r.best.length) { b.h2('Steadiest habits'); for (const x of r.best) b.bar(x.h.name, x.c.share, pct(x.c.share)); }
  if (r.hardest.length) { b.h2('Hardest to fit in'); for (const x of r.hardest) b.bar(x.h.name, x.c.share, pct(x.c.share)); }
  if (r.reflections.length) { b.h2('In your words'); for (const x of r.reflections) b.quote(x.text, `${x.label}, ${fmt(x.date, { month: 'long', day: 'numeric' })}`); }
  if (r.themes.length) { b.h2('What kept coming up'); b.text(r.themes.map((t) => t.word).join(', '), { font: 'Lora', size: 12 }); }
  if (r.observations.length) { b.h2('Things that go together'); for (const o of r.observations) b.text(o.text); b.small('Observations, not causes.'); }
  b.h2('For next month'); for (const x of r.suggestions) b.text(x, { gap: 2.5 });
  return b.done();
}

export async function yearPdf() {
  const y = yearReview(), b = await Book.open(`My year in review, ${YEAR}`), f = row('future') ?? ({} as any), over = today() >= END;
  const when = (d: string) => (d.length === 7 ? fmt(d + '-01', { month: 'long' }) : fmt(d, { month: 'long', day: 'numeric' }));
  b.cover('My year in review', `${settings().name ? settings().name + ', ' : ''}${YEAR}${over ? '' : ' so far'}`, f.who ?? '');
  b.h1('The year in numbers');
  b.stats([['Hours reading', hours(y.sum.readMin)], ['Books finished', String(y.books.length)], ['Podcasts completed', String(y.podcasts.length)], ['Things learned', String(y.knowledgeCount)], ['Days completed', String(y.sum.complete)], ['Evenings reflected', String(y.sum.reflections)], ['Goals done', String(y.sum.goalsDone)], ['Exercise days', String(y.sum.exercise)]]);
  b.h2('Reading, month by month');
  const top = Math.max(1, ...y.months.map((m) => m.readMin));
  y.months.forEach((m, i) => { if (m.days) b.bar(fmt(`${YEAR}-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' }), m.readMin / top, hours(m.readMin)); });
  const part = (t: string, list: unknown[], draw: () => void) => { if (list.length) { b.page(); b.h1(t); draw(); } };
  part('Books and podcasts', [...y.books, ...y.podcasts], () => { for (const x of y.books) b.text(x, { font: 'Lora', size: 12, gap: 1 }); if (y.podcasts.length) { b.h2('Podcasts'); for (const p of y.podcasts) b.text([p.show, p.episode].filter(Boolean).join(': ') || 'Untitled', { size: 9.5, gap: 0.5 }); } });
  part('What I learned', y.knowledge, () => y.knowledge.forEach((k) => b.quote(k.text || k.title, `${k.title}, ${when(k.date)}`)));
  part('Milestones', y.milestones, () => y.milestones.forEach((m) => b.quote([m.title, m.text].filter(Boolean).join('. '), when(m.date))));
  part('Best memories', y.memories, () => y.memories.forEach((m) => b.quote(m.text, when(m.date))));
  part('What I came through', y.challenges, () => y.challenges.forEach((m) => b.quote(m.text, when(m.date))));
  part('How my goals changed', y.goalStory, () => y.goalStory.forEach((m) => b.quote(m.text, when(m.when))));
  part('From the journal', [...y.entries, ...y.proud], () => [...y.entries, ...y.proud].forEach((m) => b.quote(m.text, when(m.date))));
  part('Themes', y.themes, () => b.text(y.themes.map((t) => t.word).join(', '), { font: 'Lora', size: 15, lead: 1.7 }));
  if (over && f.letter) part('The letter I wrote in ' + YEAR, [1], () => b.text(f.letter, { font: 'Lora', size: 12, lead: 1.7 }));
  const letter = String(row('year')?.letter ?? '').trim();
  if (letter) part('A letter to my future self', [1], () => b.text(letter, { font: 'Lora', size: 12, lead: 1.7 }));
  return b.done();
}

export async function journalPdf() {
  const b = await Book.open('My journal'), f = row('future') ?? ({} as any);
  b.cover('My journal', `${settings().name || ''}${settings().name ? ', ' : ''}${YEAR}`);
  const intents = FUTURE.filter(([k]) => String(f[k] ?? '').trim());
  if (intents.length) { b.h1('My future self'); for (const [k, t] of intents) { b.small(t, 0.5, 8); b.text(f[k], { font: 'Lora', size: 11.5, gap: 4 }); } b.page(); }
  for (const d of rows('day:').map((r) => r.id.slice(4)).filter((x) => x <= today()).sort()) {
    const a = dayAnswers(d); if (!a.length) continue;
    const ring = habitRing(d);
    b.y += 4; b.h1(fmt(d)); b.small(`${ring.done > ring.target ? ring.done : `${ring.done} of ${ring.target}`} core habits${day(d).bad ? '. A difficult day.' : ''}`, 3);
    for (const x of a) { b.small(x.q, 0.3, 8); b.text(({ yes: 'Yes', partly: 'Partly', no: 'Not today', none: 'None set' } as Record<string, string>)[x.a] ?? x.a, { font: 'Lora', size: 11, gap: 3 }); }
  }
  const weeks = rows('week:').sort((x, y) => x.id.localeCompare(y.id)).map((w) => ({ w: w.id.slice(5), a: reviewAnswers(w.id.slice(5)) })).filter((x) => x.a.length);
  if (weeks.length) { b.page(); b.h1('Sunday reviews'); for (const x of weeks) { b.h2('Week of ' + fmt(x.w, { month: 'long', day: 'numeric' })); for (const q of x.a) { b.small(q.q, 0.3, 8); b.text(q.a, { font: 'Lora', size: 11, gap: 3 }); } } }
  const k = knowledgeEntries().filter((x) => !x.id.startsWith('day:')).reverse();
  if (k.length) { b.page(); b.h1('Knowledge'); for (const x of k) b.quote(x.text || x.title, [x.title, x.kind, fmt(x.date, { month: 'long', day: 'numeric' })].filter(Boolean).join(', ')); }
  return b.done();
}
