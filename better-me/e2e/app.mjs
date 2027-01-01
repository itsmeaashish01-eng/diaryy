// The app itself, in a browser at iPhone size, against the real Worker:
// signing up, saving, closing, going offline, syncing with a second device.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { checker, startPushService, startWorker } from './harness.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const shots = new URL('./shots/', import.meta.url).pathname; mkdirSync(shots, { recursive: true });
const push = startPushService(8892), w = await startWorker(8882, { TEST_PUSH_ORIGIN: push.origin }), t = checker('app');
// The full browser: the cut-down headless build can't grant notifications.
const browser = await chromium.launch({ channel: 'chromium' });
const { defaultBrowserType, ...iphone } = devices['iPhone 15 Pro'];
const problems = [];
const watch = (p) => { p.on('pageerror', (e) => problems.push('error: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|status of 4(01|03)/.test(m.text())) problems.push(m.text()); }); return p; };
const EMAIL = 'me@example.com', PW = 'a quiet morning walk', GOAL = 'Finish the zebra manuscript', SECRET = 'Tangerine sunset over the harbor';
let p;
try {
  const phone = await browser.newContext({ ...iphone, timezoneId: 'America/New_York', permissions: ['notifications', 'clipboard-read', 'clipboard-write'] });
  // No browser push service is reachable here, so hand the app a
  // subscription to the pretend one. Everything after that is real.
  await phone.addInitScript((sub) => { if (window.PushManager) PushManager.prototype.subscribe = async () => ({ endpoint: sub.endpoint, toJSON: () => sub, unsubscribe: async () => true }); }, push.subscription());
  p = watch(await phone.newPage());
  p.setDefaultTimeout(8000);

  console.log('first opening');
  await p.goto(w.base);
  await p.screenshot({ path: shots + 'welcome.png' });
  await p.getByRole('button', { name: 'Create my account' }).click();
  await p.getByLabel('Email', { exact: true }).fill(EMAIL); await p.getByLabel('Password', { exact: true }).fill('short');
  await p.getByRole('button', { name: 'Create account' }).click();
  t.ok('a weak password is explained', await p.getByRole('alert').textContent().then((x) => /ten characters/.test(x)));
  await p.getByLabel('Password', { exact: true }).fill(PW); await p.getByRole('button', { name: 'Create account' }).click();
  const recovery = await p.getByTestId('recovery').textContent();
  t.ok('a recovery code is shown', /^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/.test(recovery), recovery);
  await p.getByRole('checkbox', { name: /saved my recovery/ }).click(); await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByText('6 chosen').waitFor();
  await p.getByRole('checkbox', { name: 'Floss' }).click(); await p.getByText('7 chosen').waitFor();
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: /Turn on reminders|Not now|Continue in the browser/ }).first().waitFor();
  t.ok('an iPhone browser is told to install first', await p.getByText('Add it to your Home Screen').isVisible());
  await p.getByRole('button', { name: 'Continue in the browser' }).click();
  await p.getByText('Aashish.').waitFor();

  console.log('morning');
  const set = async (hash) => { await p.goto(w.base + '/#' + hash); };
  const next = () => p.getByRole('button', { name: /^(Continue|Begin the day|Finish)$/ }).click();
  await set('/morning');
  await p.getByRole('radio', { name: 'Regular workday' }).click(); await next();
  await p.getByRole('radio', { name: 'Good' }).click(); await p.getByRole('button', { name: 'Half an hour more' }).click(); await next();
  await p.getByLabel('Most important goal', { exact: true }).fill(GOAL);
  await p.screenshot({ path: shots + 'morning-goal.png' });
  await p.reload(); // closed mid-question, without pressing anything
  await p.goto(w.base + '/#/today'); await p.goto(w.base + '/#/morning'); await next(); await next();
  t.eq('an unfinished answer survives closing the app', await p.getByLabel('Most important goal', { exact: true }).inputValue(), GOAL);
  await next();
  for (const [i, x] of ['Call mother', 'Walk', 'Read'].entries()) await p.getByLabel(`Thing ${i + 1}`, { exact: true }).fill(x);
  await next();
  for (const x of ['Dinner', SECRET, 'A walk', 'Thank the nurse']) { await p.locator('textarea').fill(x); await next(); }
  await p.getByText('You’re set.').waitFor(); await p.getByRole('button', { name: 'Done' }).click();
  await p.getByText(GOAL).waitFor();
  t.ok('the goal and the three things are on Today', await p.getByRole('checkbox', { name: 'Call mother' }).isVisible());
  const done = (name) => p.getByRole('checkbox', { name }).getAttribute('aria-checked');
  await p.getByRole('checkbox', { name: 'Drink enough water' }).click();
  t.eq('a habit can be ticked', await done('Drink enough water'), 'true');
  await p.reload(); await p.getByText(GOAL).waitFor();
  t.eq('and stays ticked after reopening', await done('Drink enough water'), 'true');

  console.log('reading');
  await set('/read');
  await p.getByRole('button', { name: 'Start reading' }).click();
  await p.evaluate(() => { const x = JSON.parse(localStorage['bm-timer']); x.started -= 20 * 60_000; localStorage['bm-timer'] = JSON.stringify(x); });
  await p.reload(); await p.getByRole('button', { name: 'Finish' }).click();
  t.eq('the timer keeps going while the app is closed', await p.getByLabel('Minutes', { exact: true }).inputValue(), '20');
  await p.getByLabel('Title or topic', { exact: true }).fill('Aequanimitas'); await p.getByLabel('What did you learn?', { exact: true }).fill('Equanimity is practised, not felt');
  await p.getByRole('button', { name: 'Done' }).click();
  await p.getByText('25:00').waitFor();
  t.ok('remaining time is shown', true);
  await p.getByRole('button', { name: 'Log one' }).click(); await p.getByLabel('Podcast name', { exact: true }).fill('Curbsiders'); await p.getByRole('button', { name: 'Done' }).click();
  await set('/journal/knowledge'); await p.getByPlaceholder('Search what I’ve learned').fill('practised equanimity');
  t.ok('what you learned can be searched', await p.getByText('Equanimity is practised').isVisible());

  console.log('offline');
  await p.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await p.waitForFunction(async () => (await caches.keys()).length > 0);
  const dirty = (pg) => pg.evaluate(() => new Promise((ok) => { const r = indexedDB.open('better-me'); r.onsuccess = () => { const q = r.result.transaction('docs').objectStore('docs').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((d) => d.dirty).length); }; }; }));
  const synced = async (pg) => { await pg.waitForTimeout(300); for (let i = 0; await dirty(pg); i++) { if (i > 50) throw new Error('never synced'); await pg.waitForTimeout(200); } };
  await synced(p); await phone.setOffline(true);
  await p.goto(w.base + '/#/today'); await p.reload(); await p.getByText(GOAL).waitFor();
  t.ok('opens with no connection', true);
  await p.getByRole('checkbox', { name: 'Floss' }).click();
  await set('/evening');
  await p.getByRole('radio', { name: '8', exact: true }).click(); await next(); await p.getByRole('radio', { name: 'Bright' }).click(); await next();
  t.ok('the evening shows the morning’s goal', await p.getByText(GOAL).isVisible());
  await p.screenshot({ path: shots + 'evening-goal.png' });
  await p.getByRole('radio', { name: 'Yes' }).click(); await next();
  await p.getByLabel('What was the best part of today?', { exact: true }).fill('Coffee with an old friend'); await next();
  await p.getByRole('textbox', { name: /tomorrow’s most important goal/ }).fill('Rest properly'); await next();
  await p.getByText('Thank you for showing up.').waitFor(); await p.screenshot({ path: shots + 'evening-done.png' });
  await p.getByRole('button', { name: 'Go a little deeper' }).click();
  const asked = await p.locator('h1').textContent();
  t.ok('the deeper questions follow', !!asked, asked);
  await p.goto(w.base + '/#/today');
  await p.reload(); await p.getByText(GOAL).waitFor();
  t.eq('offline changes survive a restart', await done('Floss'), 'true');

  console.log('a second device');
  const mac = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'America/New_York' }), m = watch(await mac.newPage()); m.setDefaultTimeout(8000);
  await m.goto(w.base); await m.getByRole('button', { name: 'Sign in' }).click();
  await m.getByLabel('Email', { exact: true }).fill(EMAIL); await m.getByLabel('Password', { exact: true }).fill(PW); await m.getByRole('button', { name: 'Sign in' }).click();
  await m.getByRole('button', { name: 'Not now' }).click(); await m.getByText(GOAL).waitFor();
  t.ok('the Mac has the journal after signing in', true);
  t.eq('but not yet what the phone did offline', await m.getByRole('checkbox', { name: 'Floss' }).getAttribute('aria-checked'), 'false');
  await m.getByRole('checkbox', { name: 'Exercise or walk for 30 minutes' }).click(); await synced(m); // same day, other habit
  await phone.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online')));
  await p.waitForFunction(() => document.querySelector('main')?.innerText.includes('Exercise'));
  await p.locator('[role=checkbox][aria-checked=true]', { hasText: 'Exercise or walk' }).waitFor();
  await synced(p);
  t.eq('the phone keeps its own offline work', await done('Floss'), 'true');
  await m.evaluate(() => dispatchEvent(new Event('online'))); await m.locator('[role=checkbox][aria-checked=true]', { hasText: 'Floss' }).waitFor();
  t.ok('both devices end up with both changes', true);
  await m.screenshot({ path: shots + 'mac-today.png' });

  console.log('privacy on the server');
  const files = execSync(`find ${w.dir} -type f`).toString().trim().split('\n'), raw = Buffer.concat(files.map((f) => readFileSync(f)));
  t.ok('the database holds records', raw.includes('reminder_state') && raw.length > 50_000);
  t.eq('none of what you wrote is readable in it', [GOAL, SECRET, 'Equanimity', 'Coffee with an old friend', 'Aequanimitas', PW, recovery].filter((x) => raw.includes(x)), []);

  console.log('reminders, from the app');
  await p.evaluate(() => { Object.defineProperty(navigator, 'standalone', { value: true }); });
  await p.evaluate(() => { location.hash = '/reminders'; });
  await p.getByRole('switch', { name: 'Notifications on this device' }).click();
  await p.getByRole('button', { name: 'Send a test now' }).click(); await p.getByText('Sent. It should').waitFor();
  t.ok('the test button reaches the phone', push.got.some((g) => /working/.test(g.msg.body)));
  await p.screenshot({ path: shots + 'reminders.png', fullPage: true });
  await p.getByRole('switch', { name: '12:00 PM reminder' }).click(); await synced(p); await p.waitForTimeout(600);
  const { wallToUtc, wallClock, addDays } = await import('../shared/time.ts');
  const NY = 'America/New_York', tm = addDays(wallClock(Date.now(), NY).date, 1);
  const before = push.got.length; for (const h of [7, 12]) await w.tick(wallToUtc(tm, h * 60, NY));
  t.eq('the app’s settings drive the scheduler', push.got.slice(before).map((g) => g.msg.title), ['Good morning, Aashish.']);
  // Hand that exact payload to the service worker, as the browser would.
  const cdp = await phone.newCDPSession(p); let reg; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg ??= e.registrations[0]?.registrationId; });
  await cdp.send('ServiceWorker.enable'); await p.waitForTimeout(300);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: w.base, registrationId: reg, data: JSON.stringify(push.got.at(-1).msg) });
  let shown; for (let i = 0; !shown && i < 20; i++) { await p.waitForTimeout(150); shown = await p.evaluate(async () => { const [n] = await (await navigator.serviceWorker.ready).getNotifications(); return n && `${n.title} ${n.body}`; }); }
  t.eq('and the phone displays it', shown, 'Good morning, Aashish. What will make today meaningful?');
  await p.goto(w.base + '/#/today?r=reading&d=' + tm); await p.getByRole('button', { name: '30 min', exact: true }).waitFor();
  await p.screenshot({ path: shots + 'reminder-sheet.png' });
  await p.getByRole('button', { name: '30 min', exact: true }).click(); await p.getByText('I’ll remind you in 30 minutes.').waitFor();
  t.ok('a tapped reminder can be snoozed', true);

  console.log('hard days, planner, files');
  await p.getByRole('button', { name: 'Today was difficult' }).click();
  t.ok('a difficult day becomes five small things', await p.getByText('You don’t have to win every day.').isVisible() && (await p.getByRole('checkbox').count()) === 5);
  await p.waitForTimeout(500); await p.screenshot({ path: shots + 'difficult.png' });
  await p.getByRole('button', { name: 'Return to my usual day' }).click();
  await p.goto(w.base + '/#/planner/2027-03-10');
  await p.getByRole('button', { name: 'Fill in my call schedule' }).click(); await p.getByRole('radio', { name: 'On-call day' }).click();
  for (const d of ['March 12', 'March 16', 'March 20']) await p.getByRole('button', { name: new RegExp(d + ',') }).click();
  await p.getByRole('radio', { name: /Overnight/ }).click(); await p.getByRole('button', { name: /March 12,/ }).click();
  t.ok('call days can be painted onto the month', await p.getByRole('button', { name: /March 12, On-call day, overnight/ }).isVisible());
  await p.getByRole('button', { name: 'Done' }).click();
  await p.getByRole('button', { name: 'Add to planner' }).click(); await p.getByLabel('What', { exact: true }).fill('Grand rounds'); await p.getByLabel('Time', { exact: true }).fill('08:00'); await p.getByRole('button', { name: 'Done' }).click();
  t.ok('events land on their day', await p.getByRole('button', { name: /Grand rounds/ }).isVisible());
  await p.addInitScript(() => { navigator.canShare = () => false; }); await p.goto(w.base + '/#/planner/year'); await p.reload();
  const download = async (button) => { const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: button }).click()]); return readFileSync(await d.path()); };
  const ics = (await download('Export to Apple Calendar')).toString();
  t.ok('the planner exports as a calendar', /SUMMARY:On-call day \(overnight\)/.test(ics) && /DTSTART:20270\d{3}T080000/.test(ics) && !/[^\r]\n/.test(ics));
  await p.goto(w.base + '/#/profile');
  const backup = (await download(/Full backup/)).toString(), csvj = (await download('Journal as CSV')).toString(), csvh = (await download('Habits as CSV')).toString(), pdf = await download('Journal as PDF');
  t.ok('JSON, CSV and PDF all export', JSON.parse(backup).records.length > 5 && csvj.includes(SECRET) && csvh.includes('Floss') && pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length > 20_000, [backup.length, csvj.length, csvh.length, pdf.length]);

  console.log('leaving and coming back');
  await synced(p); await p.getByRole('button', { name: 'Sign out', exact: true }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click(); await p.getByText('A year of becoming').waitFor();
  const left = await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('better-me'); r.onsuccess = () => { const q = r.result.transaction('docs').objectStore('docs').count(); q.onsuccess = () => ok(q.result); }; }));
  t.eq('signing out clears the device', left, 0);
  await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('button', { name: 'Forgot password' }).click();
  await p.getByLabel('Email', { exact: true }).fill(EMAIL); await p.getByLabel('Recovery code', { exact: true }).fill(recovery.toLowerCase()); await p.getByLabel('New password', { exact: true }).fill('another quiet walk');
  await p.getByRole('button', { name: 'Set new password' }).click(); await p.getByRole('button', { name: 'Continue in the browser' }).click(); await p.getByText(GOAL).waitFor();
  t.ok('the recovery code brings the whole journal back', true);
  await m.evaluate(() => dispatchEvent(new Event('online'))); await m.getByText('Please sign in again').waitFor();
  t.ok('the other device must sign in again, and keeps its copy', await m.getByText(GOAL).isVisible());

  const solo = await browser.newContext({ ...iphone, timezoneId: 'America/New_York' }), s = watch(await solo.newPage()); s.setDefaultTimeout(8000);
  await s.goto(w.base); await s.getByRole('button', { name: 'Use without an account' }).click(); await s.getByRole('button', { name: 'Continue' }).click(); await s.getByText('Aashish.').waitFor();
  await s.goto(w.base + '/#/profile');
  await s.getByLabel('Backup file', { exact: true }).setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) }); await s.getByText(/Restored \d+ records/).waitFor();
  await s.goto(w.base + '/#/today'); await s.getByText(GOAL).waitFor();
  t.ok('a backup restores onto a device with no account', true);
  await s.goto(w.base + '/#/profile'); await s.getByLabel('Backup file', { exact: true }).setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') });
  t.ok('a wrong file is refused politely', await s.getByText('isn’t a Better Me backup').isVisible({ timeout: 3000 }).catch(() => false) || (await s.getByText('isn’t a Better Me backup').waitFor().then(() => true)));
  t.eq('no errors or blocked resources along the way', problems, []);
} catch (e) { t.ok('ran to the end', false, String(e.message).slice(0, 900)); await p?.screenshot({ path: shots + 'failure.png' }); console.log(problems, await p?.evaluate(async () => ({ url: location.href, api: await fetch('/api/sync?since=0').then(async (r) => [r.status, (await r.json()).docs?.length], String), docs: await new Promise((ok) => { const r = indexedDB.open('better-me'); r.onsuccess = () => { const q = r.result.transaction('docs').objectStore('docs').getAll(); q.onsuccess = () => ok(q.result.map((d) => [d.id.slice(0, 16), d.rev, d.dirty])); }; }) })).catch(String)); }
const failed = t.end(); await browser.close(); push.stop(); w.stop(); process.exit(failed ? 1 : 0);
