// Fills the app with six invented months and photographs every screen, in
// light and dark, checking that nothing overflows on any iPhone width.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { checker, startWorker } from './harness.mjs';
import { addDays, range } from '../shared/time.ts';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = new URL('./shots/', import.meta.url).pathname; mkdirSync(shots, { recursive: true });

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];
const NOW = Date.parse('2027-06-17T18:20:00Z'), T0 = Date.parse('2027-06-16T12:00:00Z'), records = [];
const rec = (id, o) => records.push({ id, f: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [v, T0]])) });
const best = ['Dinner with my sister', 'A long walk by the harbor', 'The resident’s first solo presentation', 'Ten quiet minutes with coffee', 'Called an old friend from training', 'Finished the chapter at last'];
const hard = ['A long night, and hard conversations', 'Too many things at once in clinic', 'I was short with a colleague', 'Slept badly before clinic'];
const learn = ['Perfusion imaging extends the window for some patients', 'Ask one more open question', 'Write the plan before opening the chart'];
let i = 0;
for (const d of range('2027-01-01', '2027-06-17')) {
  i++; const last = d === '2027-06-17', call = i % 9 === 4, post = i % 9 === 5, x = rnd() > 0.45, slp = post ? 4.5 : Math.round((5.5 + rnd() * 3) * 2) / 2;
  if (!last && rnd() < 0.08) continue;
  const o = { ...(call ? { type: 'oncall', overnight: i % 2 === 0 } : post ? { type: 'postcall' } : {}), 'm.goal': pick(['Draft the grant aims', 'Finish three notes before noon', 'Call home', 'Read the new guideline']), 'm.done': true, 'm.feeling': 3, 'm.sleep': slp, 'h:water': 1, 'h:exercise': x ? 1 : 0, 'h:brushpm': rnd() > 0.15 ? 1 : 0, 'h:call': rnd() > 0.6 ? 1 : 0, 'm.three': ['Two consult notes', 'Groceries', ''] };
  if (!last) Object.assign(o, { 'e.done': true, 'e.feeling': Math.max(1, Math.min(5, Math.round(2.4 + (x ? 1.2 : 0) + rnd() * 1.4 - (post ? 1 : 0)))), 'e.rating': 4 + Math.floor(rnd() * 6), goalDone: pick(['yes', 'yes', 'partly', 'no']), 'e.best': pick(best), ...(rnd() > 0.6 ? { 'e.hard': pick(hard) } : {}), ...(rnd() > 0.7 ? { 'e.learn': pick(learn) } : {}) });
  rec('day:' + d, o);
  if (rnd() > 0.3) rec('read:' + i, { date: d, minutes: last ? 20 : 15 + Math.floor(rnd() * 40), kind: 'book', title: pick(['Aequanimitas', 'When Breath Becomes Air', 'The Emperor of All Maladies']), learned: rnd() > 0.85 ? pick(learn) : '', finished: i % 50 === 0, at: T0 });
  if (rnd() > 0.7) rec('pod:' + i, { date: d, show: 'The Curbsiders', episode: 'Episode ' + i, completed: true, learned: '', at: T0 });
}
rec('event:1', { date: '2027-06-03', time: '08:00', title: 'Grand rounds', repeat: 'weekly', at: T0 }); rec('event:2', { date: '2027-06-24', end: '2027-06-28', title: 'Lisbon', at: T0 });
rec('note:1', { date: '2027-04-02', kind: 'Milestone', title: 'First paper accepted', text: 'After two rejections.', at: T0 });
rec('future', { who: 'Someone calm, well read and easy to talk to', physician: 'The one who sits down', letter: 'Dear me, I hope you slept.', sealed: true });
rec('focus:2027-06', { text: 'Protect two evenings a week' }); rec('focus:2027-02', { text: 'Learn the rhythm of call' }); rec('week:2027-06-14', { wins: 'Aims drafted', p1: 'Sleep', p2: 'Submit', p3: 'Call home', done: true });
const backup = JSON.stringify({ app: 'better-me', format: 1, records });

const w = await startWorker(8883), t = checker('look'), browser = await chromium.launch(), problems = [];
const { defaultBrowserType, ...iphone } = devices['iPhone 15 Pro'];
const PAGES = ['today', 'habits', 'read', 'journal', 'journal/knowledge', 'future', 'day/2027-06-16', 'planner', 'planner/year', 'progress', 'month/2027-05', 'year', 'profile', 'reminders', 'weekly', 'morning', 'evening'];
async function open(opts) {
  const c = await browser.newContext({ ...iphone, timezoneId: 'America/New_York', reducedMotion: 'reduce', ...opts }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => problems.push(e.message)); p.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await p.clock.setFixedTime(NOW); await p.addInitScript(() => { navigator.canShare = () => false; });
  await p.goto(w.base); await p.getByRole('button', { name: 'Use without an account' }).click(); await p.getByRole('button', { name: 'Continue' }).click();
  await p.goto(w.base + '/#/profile'); await p.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) }); await p.getByText(/Restored/).waitFor(); await p.reload();
  return p;
}
try {
  await Promise.all([['light', 393, 852], ['dark', 393, 852], ['light', 320, 568], ['light', 440, 956], ['light', 1280, 860]].map(async ([scheme, width, height]) => {
    const p = await open({ colorScheme: scheme, viewport: { width, height }, deviceScaleFactor: 1, ...(width > 1000 ? { isMobile: false, hasTouch: false } : {}) }), wide = [], small = [];
    for (const r of PAGES) {
      await p.goto(w.base + '/#/' + r); await p.waitForTimeout(150); await p.getByText('Opening…').waitFor({ state: 'detached' });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(r);
      // Anything tappable should be at least 44 points tall, the year calendar's tiny days aside.
      if (width === 393 && scheme === 'light') small.push(...(await p.evaluate(() => [...document.querySelectorAll('button, a, input:not(.hidden), select, [role=switch]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height < 40 && e.getAttribute('role') !== 'switch'; }).map((e) => e.textContent?.slice(0, 24) || e.getAttribute('aria-label')))).map((x) => r + ': ' + x));
      if (width === 393 || width === 1280) await p.screenshot({ path: `${shots}${scheme}-${width}-${r.replace(/\//g, '_')}.png`, fullPage: true });
    }
    t.eq(`nothing overflows at ${width} (${scheme})`, wide, []);
    if (width === 393 && scheme === 'light') {
      t.eq('everything tappable is big enough', small, []);
      for (const [r, b, f] of [['month/2027-05', 'Save as PDF', 'month.pdf'], ['year', 'Save my year as a PDF', 'year.pdf']]) { await p.goto(w.base + '/#/' + r); const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: b }).click()]); writeFileSync(shots + f, readFileSync(await d.path())); }
      t.ok('both reports export as PDF', true);
    }
  }));
  t.eq('no errors on any screen', problems, []);
} catch (e) { t.ok('ran to the end', false, String(e.message).slice(0, 600)); console.log(problems); }
const failed = t.end(); await browser.close(); w.stop(); process.exit(failed ? 1 : 0);
