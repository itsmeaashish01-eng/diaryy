// The edition that lives inside Claude: one page, in a sandboxed frame like
// the real one, against a stand-in for the page database. Two devices, lost
// browser storage, and a check that nothing readable is ever handed over.
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { checker } from './harness.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = new URL('./shots/', import.meta.url).pathname; mkdirSync(shots, { recursive: true });
const t = checker('claude'), html = readFileSync(new URL('../dist-claude/index.html', import.meta.url), 'utf8');

// No network at all, and no fetch of data: addresses, as on the real page.
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'";
const server = createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/page') { r.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': CSP }); r.end(html); return; }
  if (u.pathname !== '/') { r.writeHead(404).end(); return; }
  const sandbox = 'allow-scripts allow-forms' + (u.searchParams.has('storage') ? ' allow-same-origin' : '');
  r.writeHead(200, { 'Content-Type': 'text/html' });
  r.end(`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="${sandbox}" src="/page"></iframe>`);
}).listen(8894);

const store = new Map(), saved = []; let calls = 0, busy = 0, down = false;
const rpc = (_, op, path, arg) => {
  calls++;
  if (down) return { err: 'unavailable' };
  if (calls % 23 === 0) { busy++; return { err: 'resource_exhausted' }; } // the real one pushes back
  const parts = path.split('/');
  if (parts.some((x) => !/^[\w\-.~:@+]{1,200}$/.test(x)) || (parts.length % 2 === 0) === (op === 'query')) return { err: 'invalid_argument' };
  if (!path.startsWith('data/users/u_me/')) return { err: 'invalid_argument' };
  if (op === 'get') return { ok: store.get(path) ?? null };
  if (op === 'set') { if (JSON.stringify(arg).length > 262144) return { err: 'invalid_argument' }; store.set(path, arg); return { ok: 1 }; }
  if (op === 'delete') { store.delete(path); return { ok: 1 }; }
  let rows = [...store].filter(([k]) => k.startsWith(path + '/') && k.split('/').length === parts.length + 1).map(([k, d]) => ({ id: k.split('/').at(-1), d }));
  if (arg.w) rows = rows.filter((x) => x.d[arg.w[0]] >= arg.w[2]);
  if (arg.o) rows.sort((a, b) => a.d[arg.o] - b.d[arg.o]);
  return { ok: rows.slice(0, arg.n ?? 1000) };
};
const fake = () => {
  const call = async (...a) => { const r = await window.__rpc(...a); if (r.err) throw { code: r.err, message: r.err }; return r.ok; };
  const snap = (id, d) => ({ id, exists: !!d, data: () => (d ? Object.freeze(d) : undefined), metadata: { fromCache: false } });
  const ref = (p) => ({ get: async () => snap(p.split('/').at(-1), await call('get', p)), set: (d) => call('set', p, d), delete: () => call('delete', p) });
  const q = (p, a) => ({ where: (...w) => q(p, { ...a, w }), orderBy: (o) => q(p, { ...a, o }), limit: (n) => q(p, { ...a, n }), get: async () => ({ docs: (await call('query', p, a)).map((x) => snap(x.id, x.d)), metadata: { fromCache: false } }) });
  const caps = {
    db: { doc: ref, collection: (p) => ({ ...q(p, {}), doc: (id) => ref(p + '/' + id) }) }, user: { id: async () => 'u_me' },
    downloads: { save: async ({ filename, data }) => { const s = typeof data === 'string' ? data : new TextDecoder('latin1').decode(await data.arrayBuffer()); await window.__save(null, filename, s); return { status: 'saved' }; } },
  };
  window.claude = { use: async (n) => caps[n] ?? null };
};

const browser = await chromium.launch(), problems = [], { defaultBrowserType, ...iphone } = devices['iPhone 15 Pro'];
async function device(opts, storage, before) {
  const c = await browser.newContext({ ...iphone, timezoneId: 'America/New_York', ...opts });
  await c.exposeFunction('__rpc', (...a) => rpc(null, ...a)); await c.exposeFunction('__save', (_, n, d) => { saved.push([n, d]); });
  await c.addInitScript(fake);
  await before?.(c);
  const p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => problems.push('error: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) problems.push(m.text()); });
  await p.goto('http://localhost:8894/' + (storage ? '?storage' : ''));
  return { p, f: p.frameLocator('iframe'), frame: () => p.frames()[1] };
}
const until = async (f, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await f()) return true; return false; };
const press = (f, name, exact = true) => f.getByRole('button', { name, exact }).click();
const PW = 'a quiet morning walk', GOAL = 'Finish the zebra manuscript', MACNOTE = 'Call about the lighthouse';
try {
  const phone = await device({}, true), a = phone.f;
  await a.getByText('A year of becoming').waitFor(); await phone.p.waitForTimeout(700);
  await phone.p.screenshot({ path: shots + 'claude-welcome.png' });
  t.eq('no offer to keep it only in this browser', await a.getByText('Use without an account').count(), 0);
  await press(a, 'Begin my journal'); await a.getByLabel('Password', { exact: true }).fill(PW); await press(a, 'Continue');
  const code = await a.getByTestId('recovery').textContent();
  await a.getByRole('checkbox', { name: /saved my recovery/ }).click(); await press(a, 'Continue');
  await a.getByText('6 chosen').waitFor(); await press(a, 'Continue');
  await a.getByRole('navigation').waitFor(); await phone.p.waitForTimeout(400); await phone.p.screenshot({ path: shots + 'claude-today.png' });
  t.ok('begins with just a password', true);

  const go = (d, h) => d.frame().evaluate((x) => { location.hash = x; }, h);
  await go(phone, '/morning'); await press(a, 'Continue');
  const goal = a.getByRole('textbox', { name: /most important goal/i });
  for (let i = 0; i < 6 && !(await goal.isVisible()); i++) { await press(a, 'Continue'); await phone.p.waitForTimeout(250); }
  await goal.fill(GOAL); await phone.p.waitForTimeout(800); await go(phone, '/today');
  const records = () => [...store.keys()].filter((k) => k.includes('/records/')).length;
  t.ok('entries reach Claude’s storage', await until(() => records() > 0));
  await phone.p.reload(); await a.getByText(GOAL).first().waitFor(); t.ok('reopening shows them, with no password asked', true);

  // The harshest case: a frame with no browser storage whatsoever.
  const mac = await device({ viewport: { width: 1280, height: 860 }, isMobile: false, hasTouch: false }, false), b = mac.f;
  await press(b, 'Open my journal'); await b.getByLabel('Password', { exact: true }).fill('not the password'); await press(b, 'Open');
  t.ok('a wrong password is refused', /isn’t right/.test(await b.getByRole('alert').textContent()));
  await b.getByLabel('Password', { exact: true }).fill(PW); await press(b, 'Open'); await b.getByText(GOAL).first().waitFor();
  t.ok('a second device opens the same journal', true);
  await go(mac, '/planner'); await mac.p.waitForTimeout(300); await mac.p.screenshot({ path: shots + 'claude-mac.png' });
  await go(mac, '/future'); await b.getByRole('textbox').first().fill(MACNOTE); await mac.p.waitForTimeout(700);
  await until(() => mac.frame().evaluate(() => true)); await mac.p.waitForTimeout(2500);
  await go(phone, '/future'); await phone.frame().evaluate(() => dispatchEvent(new Event('online')));
  t.ok('what one writes, the other sees', await until(async () => (await a.getByRole('textbox').first().inputValue()) === MACNOTE));

  // Both edit at once, neither having seen the other: both edits survive.
  await Promise.all([go(phone, '/habits'), go(mac, '/habits')]);
  await Promise.all([a.getByRole('checkbox', { name: 'Drink enough water' }).click(), b.getByRole('checkbox', { name: /Brush my teeth before bed/ }).click()]);
  const both = async (f) => (await f.getByRole('checkbox', { name: 'Drink enough water' }).getAttribute('aria-checked')) === 'true' && (await f.getByRole('checkbox', { name: /Brush my teeth before bed/ }).getAttribute('aria-checked')) === 'true';
  t.ok('edits made at the same moment both survive', await until(async () => { for (const d of [phone, mac]) await d.frame().evaluate(() => dispatchEvent(new Event('online'))); return (await both(a)) && (await both(b)); }, 15000));

  down = true; await go(phone, '/future'); await a.getByRole('textbox').nth(1).fill('Written while Claude was unreachable'); await phone.p.waitForTimeout(700); await phone.p.reload();
  await go(phone, '/future'); t.ok('writing survives with storage unreachable', await until(async () => (await a.getByRole('textbox').nth(1).inputValue()) === 'Written while Claude was unreachable'));
  down = false;
  await mac.p.reload(); await press(b, 'Open my journal'); await b.getByLabel('Password', { exact: true }).fill(PW); await press(b, 'Open'); await b.getByRole('navigation').waitFor(); await go(mac, '/future');
  t.ok('and syncs once it’s back', await until(async () => { await phone.frame().evaluate(() => dispatchEvent(new Event('online'))); await mac.frame().evaluate(() => dispatchEvent(new Event('online'))); return (await b.getByRole('textbox').nth(1).inputValue()) === 'Written while Claude was unreachable'; }, 20000));

  const all = JSON.stringify([...store]);
  t.ok('nothing readable is ever stored', ![GOAL, MACNOTE, PW, code, 'unreachable', 'day:2', 'h:water'].some((x) => all.includes(x)));

  await go(phone, '/reminders'); await press(a, 'Save for my calendar'); await until(() => saved.length > 0);
  const ics = saved[0]?.[1] ?? '';
  t.ok('reminders save as calendar alerts', saved[0]?.[0] === 'better-me-reminders.ics' && (ics.match(/BEGIN:VALARM/g) ?? []).length === 8 && /T070000\r\n/.test(ics) && /RRULE:FREQ=WEEKLY;BYDAY=SU;UNTIL=20271231T235959/.test(ics) && /FREQ=DAILY/.test(ics), ics.slice(0, 300));
  t.eq('no server-only controls remain', await a.getByText(/Notifications on this device|Quiet hours|Time zone/).count(), 0);
  await phone.p.screenshot({ path: shots + 'claude-reminders.png' });
  const empty = [];
  for (const r of ['month/2027-01', 'year', 'progress', 'planner/year', 'weekly', 'evening', 'read', 'journal']) {
    await go(phone, '/' + r); await phone.p.waitForTimeout(150); await a.getByText('Opening…').waitFor({ state: 'detached' });
    if (!(await a.getByRole('heading').count()) || (await phone.frame().evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))) empty.push(r + ': ' + (await a.locator('body').innerText()).slice(0, 200));
  }
  t.eq('every kind of screen opens, and fits', empty, []);
  await go(phone, '/profile'); await a.getByText('Journal as PDF').click(); await until(() => saved.length > 1);
  if (!saved[1]) { await phone.p.screenshot({ path: shots + 'claude-pdf.png' }); console.log(await a.getByRole('alert').allTextContents()); }
  t.ok('the PDF is made without fetching anything', saved[1]?.[1].startsWith('%PDF-') && saved[1][1].length > 20_000);
  await a.getByText('Full backup (JSON)').click(); await until(() => saved.length > 2); t.ok('a full backup saves', JSON.parse(saved[2][1]).records.length > 2);
  // A year of records at once, against a store that keeps saying "busy".
  const big = { app: 'better-me', format: 1, records: Array.from({ length: 520 }, (_, i) => ({ id: 'note:bulk' + i, f: { date: ['2027-01-01', 1], kind: ['Free thought', 1], title: ['n' + i, 1], text: ['x', 1] } })) };
  const before = records();
  await a.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(big)) });
  t.ok('a large backup restores and uploads in full', await until(() => records() === before + 520, 40000), [before, records(), await a.getByRole('alert').allTextContents(), (await a.locator('body').innerText()).slice(-300)]);
  // Installed on a computer: the app's own window, where it can notify.
  const shown = [], asked = [];
  const mine = await device({ viewport: { width: 1080, height: 820 }, isMobile: false, hasTouch: false }, true, async (c) => {
    await c.clock.install({ time: new Date('2027-01-04T06:57:00-05:00') });
    await c.exposeFunction('__show', (x) => { shown.push(x); }); await c.exposeFunction('__ask', (x) => { asked.push(x); });
    await c.addInitScript(() => {
      const was = window.claude.use, st = { notifications: 'prompt', 'menu-bar': 'prompt' };
      const d = { install: { state: async () => 'installed' }, window: { setOptions: async () => ({ applied: 'now' }), show: async () => {} }, app: { dock: { setIcon: async (i) => { await window.__ask('icon ' + i.slice(0, 22)); } } },
        permissions: { state: async (n) => st[n], request: async (l) => { l.forEach((n) => (st[n] = 'granted')); return st; }, manage: async () => {} },
        notification: { show: async ({ body }) => { if (st.notifications !== 'granted') throw new Error('EPERM'); await window.__show(body); } }, tray: { set: async (o) => { await window.__ask('tray ' + o.icon.slice(0, 22)); return true; }, remove: async () => {} } };
      window.claude = { use: async (n) => (n === 'desktop' ? d : was(n)) };
    });
  });
  await press(mine.f, 'Open my journal'); await mine.f.getByLabel('Password', { exact: true }).fill(PW); await press(mine.f, 'Open'); await mine.f.getByRole('navigation').waitFor();
  await go(mine, '/reminders'); await mine.f.getByRole('switch', { name: 'Notifications on this computer' }).click();
  t.ok('the computer app can turn notifications on', await until(() => /Reminders are on/.test(shown[0] ?? '')), shown);
  t.ok('it has an icon, and stays in the menu bar', await until(() => asked.some((x) => x === 'icon data:image/png;base64,') && asked.some((x) => x.startsWith('tray data:image/png'))), asked);
  await mine.p.screenshot({ path: shots + 'claude-desktop.png' });
  for (let i = 0; i < 12; i++) { await mine.p.clock.runFor(30_000); await mine.p.waitForTimeout(60); }
  t.ok('the 7:00 reminder arrives once', shown.filter((x) => /make today meaningful/.test(x)).length === 1 && shown.length === 2, shown);
  await go(mine, '/habits'); await mine.p.waitForTimeout(200);
  await mine.p.clock.fastForward('05:05:00'); for (let i = 0; i < 4; i++) { await mine.p.clock.runFor(30_000); await mine.p.waitForTimeout(60); }
  t.ok('so does noon', shown.filter((x) => /eaten/.test(x)).length === 1, shown);
  const fresh = await device({}, false); await press(fresh.f, 'Open my journal'); await press(fresh.f, 'Forgot password');
  await fresh.f.getByLabel('Recovery code', { exact: true }).fill(code.toLowerCase()); await fresh.f.getByLabel('New password', { exact: true }).fill('another quiet walk'); await press(fresh.f, 'Set new password');
  await fresh.f.getByText(GOAL).first().waitFor(); t.ok('the recovery code opens it with a new password', true);
  await go(fresh, '/journal/knowledge'); await go(fresh, '/profile'); await press(fresh.f, 'Delete account'); await fresh.f.getByLabel('Password', { exact: true }).fill('another quiet walk'); await press(fresh.f, 'Delete everything');
  t.ok('deleting leaves nothing behind', await until(() => store.size === 0, 30000), store.size);
  t.ok('the store did push back', busy > 5, busy);
  t.eq('no errors or blocked resources', problems, []);
} catch (e) { t.ok('ran to the end', false, String(e).slice(0, 700)); console.log(problems); }
await browser.close(); server.close();
process.exit(t.end() ? 1 : 0);
