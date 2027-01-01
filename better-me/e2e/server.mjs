// The API, sync rules, and reminder delivery, against the real Worker.
import { randomBytes } from 'node:crypto';
import { checker, startPushService, startWorker } from './harness.mjs';

const push = startPushService(8891);
const w = await startWorker(8881, { TEST_PUSH_ORIGIN: push.origin });
const t = checker('server');
const key = () => randomBytes(32).toString('base64url');
let cookie = '';
const call = async (path, body, { method, headers = {}, as = cookie } = {}) => {
  const r = await fetch(w.base + '/api' + path, { method: method ?? (body === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', ...(as ? { Cookie: as } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie') ?? '', data: await r.json().catch(() => null) };
};
try {
  console.log('accounts');
  t.eq('sign-up starts open', (await call('/auth/state')).data.signupOpen, true);
  const me = { email: 'a@example.com', salt: 'c2FsdA', authKey: key(), wrapped: 'w1', recAuth: key(), recWrapped: 'rw1' };
  const reg = await call('/auth/register', me); cookie = reg.cookie;
  t.ok('registers, with a locked-down cookie', reg.status === 200 && /HttpOnly/.test(reg.raw) && /SameSite=Strict/.test(reg.raw), reg);
  t.eq('a second person cannot register', (await call('/auth/register', { ...me, email: 'b@example.com' })).status, 403);
  t.eq('wrong key is refused', (await call('/auth/login', { email: me.email, authKey: key() }, { as: '' })).status, 401);
  const login = await call('/auth/login', { email: me.email, authKey: me.authKey }, { as: '' });
  t.eq('right key signs in and returns the wrapped key', [login.status, login.data.wrapped], [200, 'w1']);
  const [s1, s2, s3] = await Promise.all(['a@example.com', 'x@example.com', 'x@example.com'].map((email) => call('/auth/salt', { email }, { as: '' })));
  t.ok('an unknown address looks like a known one', s1.data.salt === 'c2FsdA' && s2.data.salt && s2.data.salt === s3.data.salt);
  t.eq('no cookie, no data', (await call('/sync?since=0', undefined, { as: '' })).status, 401);
  t.eq('another site cannot post', (await call('/sync', { changes: [] }, { headers: { Origin: 'https://evil.example' } })).status, 403);
  t.eq('bad JSON is a 400', (await fetch(w.base + '/api/sync', { method: 'POST', headers: { Cookie: cookie }, body: '{' })).status, 400);

  console.log('sync');
  const put = (oid, base, blob, as) => call('/sync', { changes: [{ oid, base, blob }] }, { as: as ?? cookie }).then((r) => r.data.results[0].rev);
  t.eq('first write', await put('d1', 0, 'A'), 1);
  t.eq('a device that never saw it is turned away', await put('d1', 0, 'B', login.cookie), null);
  t.eq('after looking, it may write', await put('d1', 1, 'AB', login.cookie), 2);
  t.eq('a stale device is turned away', await put('d1', 1, 'C'), null);
  t.eq('a write to a record the server lost is turned away', await put('ghost', 4, 'C'), null);
  const all = (await call('/sync?since=0')).data;
  t.eq('latest is what comes back', all.docs.map((d) => [d.oid, d.rev, d.blob]), [['d1', 2, 'AB']]);
  t.eq('nothing new after the cursor', (await call('/sync?since=' + all.cursor)).data.docs.length, 0);
  for (let i = 0; i < 11; i++) await call('/sync', { changes: Array.from({ length: 40 }, (_, j) => ({ oid: `p${i}-${j}`, base: 0, blob: 'x' })) });
  let since = 0, n = 0, pages = 0; for (;;) { const r = (await call('/sync?since=' + since)).data; n += r.docs.length; since = r.cursor; pages++; if (!r.more) break; }
  t.eq('pages through many records without losing any', [n, pages], [441, 2]);

  console.log('reminders');
  const bad = await Promise.all(['http://169.254.169.254/x', 'https://evil.example/x', 'https://web.push.apple.com.evil.example/x', 'https://web.push.apple.com:8443/x'].map((endpoint) => call('/push/subscribe', { subscription: { ...push.subscription(), endpoint } })));
  t.eq('only real push services are accepted', bad.map((r) => r.status), [400, 400, 400, 400]);
  t.eq('this phone is accepted', (await call('/push/subscribe', { subscription: push.subscription(), label: 'iPhone' })).status, 200);
  const test = await call('/push/test', {});
  const serverKey = (await call('/push/key')).data.key, first = push.got[0];
  t.ok('test notification arrives, decrypts, and is signed by this server', test.data.ok && first?.signed && first.k === serverKey && /working/.test(first.msg.body), { test, first });
  t.ok('signature is for that push service and expires within a day', first.claims.aud === push.origin && first.claims.exp * 1000 - Date.now() < 86_400_000);

  const { DEFAULT_REMINDERS } = await import('../shared/reminders.ts');
  const { wallToUtc } = await import('../shared/time.ts');
  const NY = 'America/New_York', at = (d, h, m = 0) => wallToUtc(d, h * 60 + m, NY);
  const state = { tz: NY, dayStart: 240, quiet: { on: true, from: '23:00', to: '06:30' }, maxPerDay: 8, overrides: {}, done: {}, events: [], reminders: DEFAULT_REMINDERS.map((r) => ({ ...r, title: r.title.replace('{name}', 'Aashish') })) };
  const save = (o) => call('/reminders', { ...state, ...o }, { method: 'PUT' });
  const during = async (times) => { const from = push.got.length; for (const x of times) await w.tick(x); return push.got.slice(from).map((g) => g.msg); };
  await save({});
  let m = await during([at('2027-03-09', 6, 59)]);
  t.eq('nothing at 6:59', m.length, 0);
  m = await during([at('2027-03-09', 7), at('2027-03-09', 7, 1)]);
  t.eq('the 7 a.m. question, once, in your words', m.map((x) => `${x.title} ${x.body}`), ['Good morning, Aashish. What will make today meaningful?']);
  await save({ done: { '2027-03-09': ['reading'] } });
  t.eq('no reading reminder once the reading is done', (await during([at('2027-03-09', 19), at('2027-03-09', 19, 30)])).length, 0);
  m = await during([at('2027-03-09', 21, 30)]);
  t.eq('the 9:30 p.m. question', m.map((x) => `${x.title} ${x.body}`), ['Hey Aashish, how was your day? Let’s take two minutes to reflect.']);
  t.ok('a tap opens the right place', m[0].url === '/#/today?r=evening&d=2027-03-09', m[0]);
  m = await during([Date.parse('2027-03-14T10:59:00Z'), Date.parse('2027-03-14T11:00:00Z')]);
  t.eq('still 7 a.m. the morning the clocks change', m.length, 1);
  await Promise.all([w.tick(at('2027-03-16', 7)), w.tick(at('2027-03-16', 7)), w.tick(at('2027-03-16', 7))]);
  t.eq('overlapping runs still send one', push.got.filter((g) => g.msg.key === 'morning@2027-03-16').length, 1);

  push.status = 500; await w.tick(at('2027-03-17', 7)); push.status = 201;
  t.eq('a failed send is tried again a minute later', (await during([at('2027-03-17', 7, 1)])).length, 1);

  await call('/push/snooze', { key: 'evening@2027-03-18', minutes: 15 });
  const now = Date.now();
  t.eq('a snooze waits', (await during([now + 14 * 60_000 - 5000])).filter((x) => x.key === 'evening@2027-03-18').length, 0);
  t.eq('then returns', (await during([now + 15 * 60_000 + 5000])).filter((x) => x.key === 'evening@2027-03-18').length, 1);
  t.eq('and replaces the original', (await during([at('2027-03-18', 21, 30)])).length, 0);
  await call('/push/snooze', { key: 'goal@2027-03-19', minutes: 15 }); await save({ done: { '2027-03-19': ['goal'] } });
  t.eq('a snooze is dropped if you finish first', (await during([Date.now() + 16 * 60_000])).filter((x) => x.key === 'goal@2027-03-19').length, 0);
  await call('/push/test', { delay: true });
  t.ok('the one-minute scheduler test works', (await during([Date.now() + 61_000])).some((x) => /scheduler/.test(x.body)));
  await save({ events: [{ id: 'e1', date: '2027-03-22', min: 900 }] });
  m = await during([at('2027-03-22', 14, 45)]);
  t.eq('planner alert, without its title', m.map((x) => x.title), ['Coming up in 15 minutes']);
  push.status = 410; await w.tick(at('2027-03-23', 7)); push.status = 201;
  t.eq('an uninstalled device is forgotten', (await call('/push/devices')).data.devices.length, 0);
  t.ok('health reports the scheduler’s last run', (await call('/health')).data.lastTick > 0);

  console.log('daily note');
  const token = (await call('/note/token', {})).data.token, bearer = { as: '', headers: { Authorization: `Bearer ${token}` } };
  t.eq('the key writes a note', (await call('/note', { date: '2027-01-02', text: 'Begin.', author: 'x', reflect: 'y' }, bearer)).status, 200);
  t.eq('which you can read', (await call('/note?date=2027-01-02')).data.note.text, 'Begin.');
  t.eq('the key cannot read the journal or the note', [(await call('/sync?since=0', undefined, bearer)).status, (await call('/note?date=2027-01-02', undefined, bearer)).status], [401, 401]);
  await call('/note/token', { off: true });
  t.eq('turned off means off', (await call('/note', { date: '2027-01-03', text: 'x' }, bearer)).status, 401);

  console.log('recovery and leaving');
  t.eq('wrong recovery code', (await call('/auth/recover', { email: me.email, recAuth: key() }, { as: '' })).status, 401);
  const nk = key(), reset = await call('/auth/reset', { email: me.email, recAuth: me.recAuth, salt: 'bmV3', authKey: nk, wrapped: 'w2' }, { as: '' });
  t.eq('recovery sets a new password and ends old sessions', [reset.status, (await call('/me')).status], [200, 401]);
  cookie = reset.cookie;
  const tries = []; for (let i = 0; i < 12; i++) tries.push((await call('/auth/login', { email: me.email, authKey: key() }, { as: '' })).status);
  t.eq('guessing is cut off', tries.at(-1), 429);
  t.eq('deleting needs the password', (await call('/account/delete', { authKey: key() })).status, 401);
  t.eq('deleting works', (await call('/account/delete', { authKey: nk })).status, 200);
  t.eq('and leaves the app free for a new account', (await call('/auth/state')).data.signupOpen, true);
} catch (e) { t.ok('ran to the end', false, String(e.stack)); console.log(w.log().slice(-3000)); }
const failed = t.end(); push.stop(); w.stop(); process.exit(failed ? 1 : 0);
