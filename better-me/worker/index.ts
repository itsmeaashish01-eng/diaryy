// The Better Me server: accounts, encrypted sync, and reminders.
//
// It is built to know as little as possible. Passwords never arrive (only a
// key derived from one), journal records arrive already encrypted, and the
// reminder table holds times and "done" flags rather than anything written.

import { cleanState, isDone, nextDue, type ReminderState } from '../shared/reminders.ts';
import { validTz, wallClock, wallToUtc } from '../shared/time.ts';
import { allowedEndpoint, b64u, makeVapid, send, unb64u, type Sub, type Vapid } from './push.ts';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SIGNUP_CODE?: string;        // optional: required to create the account
  TEST_PUSH_ORIGIN?: string;   // tests only: a pretend push service
}

const SESSION_DAYS = 400;
const COOKIE = 'bm';
const enc = new TextEncoder();

class Fail extends Error { constructor(public status: number, message: string) { super(message); } }

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
const sha = async (s: string) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const random = (n: number) => b64u(crypto.getRandomValues(new Uint8Array(n)));
function same(a: string, b: string) {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
const text = (v: unknown, max: number, name: string) => {
  if (typeof v !== 'string' || !v || v.length > max) throw new Fail(400, `Missing or invalid ${name}.`);
  return v;
};
const emailOf = (b: any) => {
  const e = text(b.email, 200, 'email').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(e)) throw new Fail(400, 'That email address doesn’t look right.');
  return e;
};

async function kv(env: Env, key: string, make: () => Promise<string>): Promise<string> {
  const get = () => env.DB.prepare('SELECT value FROM kv WHERE key=?').bind(key).first<string>('value');
  const have = await get();
  if (have) return have;
  await env.DB.prepare('INSERT OR IGNORE INTO kv(key,value) VALUES(?,?)').bind(key, await make()).run();
  return (await get())!; // whoever won the race, everyone uses the same value
}
const vapid = async (env: Env): Promise<Vapid> => JSON.parse(await kv(env, 'vapid', async () => JSON.stringify(await makeVapid())));

async function throttle(env: Env, key: string, max = 10, windowMs = 15 * 60_000) {
  const now = Date.now();
  const n = await env.DB.prepare('SELECT COUNT(*) n FROM attempts WHERE key=? AND at>?').bind(key, now - windowMs).first<number>('n');
  if ((n ?? 0) >= max) throw new Fail(429, 'Too many attempts. Please wait fifteen minutes and try again.');
  await env.DB.prepare('INSERT INTO attempts(key,at) VALUES(?,?)').bind(key, now).run();
}

const cookie = (token: string, secure: boolean, age = SESSION_DAYS * 86400) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;

async function openSession(env: Env, userId: string, secure: boolean) {
  const token = random(32), now = Date.now();
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,created_at,seen_at) VALUES(?,?,?,?)')
    .bind(await sha(token), userId, now, now).run();
  return { 'Set-Cookie': cookie(token, secure) };
}

interface User {
  id: string; email: string; salt: string; auth_hash: string; wrapped: string;
  rec_hash: string; rec_wrapped: string; seq: number; note_token_hash: string | null; token_hash: string;
}

async function session(req: Request, env: Env): Promise<User> {
  const token = /(?:^|;\s*)bm=([\w-]+)/.exec(req.headers.get('Cookie') ?? '')?.[1];
  if (!token) throw new Fail(401, 'Please sign in.');
  const now = Date.now();
  const u = await env.DB.prepare(
    'SELECT u.*, s.token_hash, s.seen_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.created_at>?',
  ).bind(await sha(token), now - SESSION_DAYS * 86_400_000).first<User & { seen_at: number }>();
  if (!u) throw new Fail(401, 'Please sign in.');
  if (now - u.seen_at > 3_600_000) await env.DB.prepare('UPDATE sessions SET seen_at=? WHERE token_hash=?').bind(now, u.token_hash).run();
  return u;
}

const findUser = (env: Env, email: string) => env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first<User>();

async function api(req: Request, env: Env, path: string): Promise<Response> {
  const url = new URL(req.url);
  const secure = url.protocol === 'https:';
  const route = `${req.method} ${path}`;
  const bearer = /^Bearer ([\w-]{20,})$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  // Cookies are SameSite=Strict; checking Origin as well means a stray
  // browser quirk can't turn another site into a writer.
  if (req.method !== 'GET' && !bearer) {
    const origin = req.headers.get('Origin');
    if (origin && new URL(origin).host !== (req.headers.get('Host') ?? url.host)) throw new Fail(403, 'Wrong origin.');
  }
  if (Number(req.headers.get('Content-Length') ?? 0) > 5_000_000) throw new Fail(413, 'Too large.');
  let b: any = {};
  if (req.method !== 'GET') {
    const raw = await req.text();
    if (raw.length > 5_000_000) throw new Fail(413, 'Too large.');
    if (raw) try { b = JSON.parse(raw); } catch { throw new Fail(400, 'Bad JSON.'); }
    if (!b || typeof b !== 'object') throw new Fail(400, 'Bad JSON.');
  }
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';

  switch (route) {
    case 'GET /health': {
      await env.DB.prepare('SELECT 1').first();
      const tick = await env.DB.prepare("SELECT value FROM kv WHERE key='last_tick'").first<string>('value');
      return json({ ok: true, lastTick: tick ? Number(tick) : null });
    }
    case 'GET /auth/state': {
      const n = await env.DB.prepare('SELECT COUNT(*) n FROM users').first<number>('n');
      return json({ signupOpen: !n, needsCode: !!env.SIGNUP_CODE });
    }
    case 'POST /auth/salt': {
      const email = emailOf(b);
      const u = await findUser(env, email);
      // An unknown address gets a stable made-up salt, so this can't be
      // used to ask who has an account here.
      const secret = await kv(env, 'salt_secret', async () => random(32));
      return json({ salt: u?.salt ?? (await sha(secret + email)).slice(0, 22) });
    }
    case 'POST /auth/register': {
      await throttle(env, `reg:${ip}`);
      if (env.SIGNUP_CODE && !same(String(b.code ?? ''), env.SIGNUP_CODE)) throw new Fail(403, 'That sign-up code isn’t right.');
      const id = crypto.randomUUID();
      // One private account per deployment: the WHERE makes "first one only" atomic.
      const r = await env.DB.prepare(
        `INSERT INTO users(id,email,salt,auth_hash,wrapped,rec_hash,rec_wrapped,created_at)
         SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users)`,
      ).bind(id, emailOf(b), text(b.salt, 64, 'salt'), await sha(text(b.authKey, 100, 'key')), text(b.wrapped, 400, 'wrapped key'),
        await sha(text(b.recAuth, 100, 'recovery key')), text(b.recWrapped, 400, 'recovery key'), Date.now()).run();
      if (!r.meta.changes) throw new Fail(403, 'This app already has its account. Please sign in instead.');
      return json({ id }, 200, await openSession(env, id, secure));
    }
    case 'POST /auth/login': {
      const email = emailOf(b);
      await throttle(env, `login:${ip}`);
      const u = await findUser(env, email);
      const ok = same(await sha(text(b.authKey, 100, 'key')), u?.auth_hash ?? 'x');
      if (!u || !ok) throw new Fail(401, 'That email and password don’t match.');
      await env.DB.prepare('DELETE FROM attempts WHERE key=?').bind(`login:${ip}`).run();
      return json({ id: u.id, wrapped: u.wrapped }, 200, await openSession(env, u.id, secure));
    }
    case 'POST /auth/recover':
    case 'POST /auth/reset': {
      const email = emailOf(b);
      await throttle(env, `rec:${ip}`);
      const u = await findUser(env, email);
      if (!u || !same(await sha(text(b.recAuth, 100, 'recovery code')), u.rec_hash)) throw new Fail(401, 'That recovery code doesn’t match.');
      if (path === '/auth/recover') return json({ recWrapped: u.rec_wrapped });
      await env.DB.batch([
        env.DB.prepare('UPDATE users SET salt=?, auth_hash=?, wrapped=? WHERE id=?')
          .bind(text(b.salt, 64, 'salt'), await sha(text(b.authKey, 100, 'key')), text(b.wrapped, 400, 'wrapped key'), u.id),
        env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id),
      ]);
      return json({ id: u.id }, 200, await openSession(env, u.id, secure));
    }
    // The daily note can be written by something that isn't signed in, such
    // as a scheduled Claude task. Its token can do this and nothing else.
    case 'POST /note': {
      if (!bearer) throw new Fail(401, 'Needs a daily-note token.');
      await throttle(env, `note:${ip}`, 30);
      const u = await env.DB.prepare('SELECT id FROM users WHERE note_token_hash=?').bind(await sha(bearer)).first<{ id: string }>();
      if (!u) throw new Fail(401, 'That token isn’t valid.');
      const date = text(b.date, 10, 'date');
      if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Fail(400, 'Date must be YYYY-MM-DD.');
      await env.DB.prepare('INSERT INTO notes(user_id,date,text,author,reflect) VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET text=excluded.text, author=excluded.author, reflect=excluded.reflect')
        .bind(u.id, date, text(b.text, 600, 'text'), String(b.author ?? '').slice(0, 120), String(b.reflect ?? '').slice(0, 400)).run();
      return json({ ok: true });
    }
  }

  const u = await session(req, env);
  switch (route) {
    case 'GET /me': return json({ id: u.id, email: u.email, noteToken: !!u.note_token_hash });
    case 'POST /auth/logout': {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(u.token_hash).run();
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', secure, 0) });
    }
    case 'POST /auth/logout-others': {
      await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(u.id, u.token_hash).run();
      return json({ ok: true });
    }
    case 'POST /auth/password': {
      await throttle(env, `pw:${u.id}`);
      if (!same(await sha(text(b.oldAuthKey, 100, 'key')), u.auth_hash)) throw new Fail(401, 'Your current password isn’t right.');
      await env.DB.batch([
        env.DB.prepare('UPDATE users SET salt=?, auth_hash=?, wrapped=? WHERE id=?')
          .bind(text(b.salt, 64, 'salt'), await sha(text(b.authKey, 100, 'key')), text(b.wrapped, 400, 'wrapped key'), u.id),
        env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(u.id, u.token_hash),
      ]);
      return json({ ok: true });
    }
    case 'POST /auth/wrapped': { // the encrypted data key, for a password change
      await throttle(env, `pw:${u.id}`);
      if (!same(await sha(text(b.authKey, 100, 'key')), u.auth_hash)) throw new Fail(401, 'Your current password isn’t right.');
      return json({ wrapped: u.wrapped });
    }
    case 'POST /account/delete': {
      await throttle(env, `pw:${u.id}`);
      if (!same(await sha(text(b.authKey, 100, 'key')), u.auth_hash)) throw new Fail(401, 'That password isn’t right.');
      const tables = ['sessions', 'docs', 'push_subs', 'reminder_state', 'sent', 'snoozes', 'notes'];
      await env.DB.batch([...tables.map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(u.id)),
        env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id)]);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', secure, 0) });
    }

    case 'GET /sync': {
      const since = Number(url.searchParams.get('since') ?? 0) || 0;
      const { results } = await env.DB.prepare('SELECT oid,rev,seq,blob FROM docs WHERE user_id=? AND seq>? ORDER BY seq LIMIT 400')
        .bind(u.id, since).all<{ oid: string; rev: number; seq: number; blob: string }>();
      return json({ docs: results, cursor: results.at(-1)?.seq ?? since, more: results.length === 400 });
    }
    case 'POST /sync': {
      if (!Array.isArray(b.changes) || b.changes.length > 40) throw new Fail(400, 'Bad changes.');
      const stmts = b.changes.flatMap((c: any) => {
        const oid = text(c.oid, 64, 'id'), blob = text(c.blob, 400_000, 'record');
        const base = Number(c.base) || 0;
        return [
          env.DB.prepare('UPDATE users SET seq=seq+1 WHERE id=?').bind(u.id),
          // Applies only if nobody else has written since this device last
          // looked. Otherwise nothing changes, and the device merges first.
          env.DB.prepare(
            `INSERT INTO docs(user_id,oid,rev,seq,blob) SELECT ?1,?2,1,(SELECT seq FROM users WHERE id=?1),?3
               WHERE ?4=0 OR EXISTS (SELECT 1 FROM docs WHERE user_id=?1 AND oid=?2)
             ON CONFLICT(user_id,oid) DO UPDATE SET blob=excluded.blob, rev=docs.rev+1, seq=excluded.seq
               WHERE docs.rev=?4 RETURNING rev`,
          ).bind(u.id, oid, blob, base),
        ];
      });
      const out = stmts.length ? await env.DB.batch<{ rev: number }>(stmts) : [];
      return json({ results: b.changes.map((c: any, i: number) => ({ oid: c.oid, rev: out[i * 2 + 1]!.results[0]?.rev ?? null })) });
    }

    case 'GET /push/key': return json({ key: (await vapid(env)).publicKey });
    case 'POST /push/subscribe': {
      const s = b.subscription ?? {};
      const endpoint = text(s.endpoint, 1000, 'endpoint');
      if (!allowedEndpoint(endpoint, env.TEST_PUSH_ORIGIN)) throw new Fail(400, 'This browser’s push service isn’t supported.');
      const p256dh = text(s.keys?.p256dh, 200, 'key'), auth = text(s.keys?.auth, 100, 'key');
      if (unb64u(p256dh).length !== 65 || unb64u(auth).length !== 16) throw new Fail(400, 'Invalid subscription.');
      await env.DB.prepare(
        `INSERT INTO push_subs(endpoint,user_id,p256dh,auth,label,created_at) VALUES(?,?,?,?,?,?)
         ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,label=excluded.label`,
      ).bind(endpoint, u.id, p256dh, auth, String(b.label ?? '').slice(0, 60), Date.now()).run();
      return json({ ok: true });
    }
    case 'POST /push/unsubscribe': {
      await env.DB.prepare('DELETE FROM push_subs WHERE user_id=? AND endpoint=?').bind(u.id, text(b.endpoint, 1000, 'endpoint')).run();
      return json({ ok: true });
    }
    case 'GET /push/devices': {
      const { results } = await env.DB.prepare('SELECT label,created_at,last_ok,last_error FROM push_subs WHERE user_id=?').bind(u.id).all();
      return json({ devices: results });
    }
    case 'POST /push/test': {
      if (b.delay) {
        // Goes the long way round, through the scheduler, which is the
        // part worth proving.
        await env.DB.prepare('INSERT OR REPLACE INTO snoozes(user_id,key,fire_at) VALUES(?,?,?)').bind(u.id, 'test@now', Date.now() + 60_000).run();
        return json({ ok: true, scheduled: true });
      }
      const n = await pushTo(env, u.id, { title: 'Better Me', body: 'Notifications are working. That’s all — carry on.', tag: 'test', url: '/#/today' });
      return json({ ok: n.sent > 0, ...n });
    }
    case 'POST /push/snooze': {
      const key = text(b.key, 120, 'reminder');
      const now = Date.now();
      let at = now + Math.min(1440, Math.max(1, Number(b.minutes) || 15)) * 60_000;
      if (b.time) { // "remind me at 20:15" in the user's own zone
        const s = await reminderState(env, u.id);
        const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(b.time));
        if (!s || !t) throw new Fail(400, 'Bad time.');
        const min = Number(t[1]) * 60 + Number(t[2]);
        const d = wallClock(now, s.tz).date;
        at = wallToUtc(d, min, s.tz);
        if (at <= now) at = wallToUtc(d, min + 1440, s.tz);
      }
      await env.DB.batch([
        env.DB.prepare('INSERT OR REPLACE INTO snoozes(user_id,key,fire_at) VALUES(?,?,?)').bind(u.id, key, at),
        // Snoozing ahead of time replaces the original, not adds to it.
        env.DB.prepare('INSERT OR IGNORE INTO sent(user_id,key,at) VALUES(?,?,0)').bind(u.id, key),
      ]);
      return json({ ok: true, at });
    }
    case 'PUT /reminders': {
      const s = cleanState(b);
      if (!s || !validTz(s.tz)) throw new Fail(400, 'Bad reminder settings.');
      await env.DB.prepare('INSERT INTO reminder_state(user_id,state,updated_at) VALUES(?,?,?) ON CONFLICT DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at')
        .bind(u.id, JSON.stringify(s), Date.now()).run();
      return json({ ok: true });
    }

    case 'GET /note': {
      const n = await env.DB.prepare('SELECT date,text,author,reflect FROM notes WHERE user_id=? AND date=?').bind(u.id, url.searchParams.get('date') ?? '').first();
      return json({ note: n ?? null });
    }
    case 'POST /note/token': {
      const token = b.off ? null : random(32);
      await env.DB.prepare('UPDATE users SET note_token_hash=? WHERE id=?').bind(token && await sha(token), u.id).run();
      return json({ token });
    }
  }
  throw new Fail(404, 'Not found.');
}

async function reminderState(env: Env, userId: string): Promise<ReminderState | null> {
  const s = await env.DB.prepare('SELECT state FROM reminder_state WHERE user_id=?').bind(userId).first<string>('state');
  return s ? JSON.parse(s) : null;
}

interface Message { title: string; body: string; tag: string; url: string; key?: string }

async function pushTo(env: Env, userId: string, msg: Message) {
  const { results } = await env.DB.prepare('SELECT endpoint,p256dh,auth FROM push_subs WHERE user_id=?').bind(userId).all<Sub>();
  const v = results.length ? await vapid(env) : null;
  let sent = 0; const errors: string[] = [];
  await Promise.all(results.map(async (sub) => {
    let error = '';
    try {
      const r = await send(v!, sub, msg, 'https://github.com/itsmeaashish01-eng/diaryy');
      if (r.status === 404 || r.status === 410) { // uninstalled, or permission withdrawn
        await env.DB.prepare('DELETE FROM push_subs WHERE endpoint=?').bind(sub.endpoint).run();
        errors.push('A device is no longer registered and was removed.');
        return;
      }
      if (r.status >= 200 && r.status < 300) sent++; else error = `${r.status} ${r.text}`;
    } catch (e) { error = String(e); }
    if (error) errors.push(error);
    await env.DB.prepare(error ? 'UPDATE push_subs SET last_error=? WHERE endpoint=?' : 'UPDATE push_subs SET last_ok=?, last_error=NULL WHERE endpoint=?')
      .bind(error || Date.now(), sub.endpoint).run();
  }));
  return { sent, devices: results.length, errors };
}

/** Runs every minute. */
export async function tick(env: Env, now: number) {
  const { results } = await env.DB.prepare(
    'SELECT user_id, state FROM reminder_state WHERE user_id IN (SELECT user_id FROM push_subs)',
  ).all<{ user_id: string; state: string }>();
  for (const row of results) {
    const s: ReminderState = JSON.parse(row.state);
    const u = row.user_id;
    const link = (id: string, date: string) => `/#/today?r=${encodeURIComponent(id)}&d=${date}`;

    const snoozed = await env.DB.prepare('DELETE FROM snoozes WHERE user_id=? AND fire_at<=? RETURNING key').bind(u, now).all<{ key: string }>();
    for (const { key } of snoozed.results) {
      const [id, date] = key.split('@') as [string, string];
      if (id === 'test') {
        await pushTo(env, u, { title: 'Better Me', body: 'This one came from the scheduler. Your reminders will arrive the same way.', tag: 'test', url: '/#/today' });
        continue;
      }
      if (isDone(s, id, date)) continue;
      const r = s.reminders.find((x) => x.id === id);
      await pushTo(env, u, r
        ? { title: r.title, body: r.body, tag: id, url: link(id, date), key }
        : { title: 'A reminder you snoozed', body: 'Open your planner for the details.', tag: id, url: link(id, date), key });
    }

    const recent = await env.DB.prepare('SELECT key, at FROM sent WHERE user_id=? AND (at>? OR at=0)').bind(u, now - 3 * 86_400_000).all<{ key: string; at: number }>();
    const today = wallClock(now, s.tz).date;
    const last = Math.max(0, ...recent.results.map((x) => x.at));
    const count = recent.results.filter((x) => x.at && wallClock(x.at, s.tz).date === today).length;
    const due = nextDue(s, now, new Set(recent.results.map((x) => x.key)), last, count);
    if (!due) continue;
    // Claim before sending. If two ticks ever overlap, one of them loses here.
    const claim = await env.DB.prepare('INSERT OR IGNORE INTO sent(user_id,key,at) VALUES(?,?,?)').bind(u, due.key, now).run();
    if (!claim.meta.changes) continue;
    const r = await pushTo(env, u, { title: due.title, body: due.body, tag: due.id, url: link(due.id, due.date), key: due.key });
    // Nothing got through and something answered with an error: let the next
    // minute try again, for as long as the reminder is still worth sending.
    if (!r.sent && r.devices && r.errors.length) await env.DB.prepare('DELETE FROM sent WHERE user_id=? AND key=?').bind(u, due.key).run();
  }
  await env.DB.batch([
    env.DB.prepare("INSERT INTO kv(key,value) VALUES('last_tick',?) ON CONFLICT DO UPDATE SET value=excluded.value").bind(String(now)),
    ...(Math.floor(now / 60_000) % 1440 === 0 ? [
      env.DB.prepare('DELETE FROM sent WHERE at>0 AND at<?').bind(now - 7 * 86_400_000),
      env.DB.prepare('DELETE FROM attempts WHERE at<?').bind(now - 86_400_000),
      env.DB.prepare('DELETE FROM sessions WHERE created_at<?').bind(now - SESSION_DAYS * 86_400_000),
    ] : []),
  ]);
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      return await api(req, env, path.slice(4));
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error('api error', path, e instanceof Error ? e.message : e);
      return json({ error: 'Something went wrong on the server. Your entries are safe on this device.' }, 500);
    }
  },
  async scheduled(event, env) { await tick(env, event.scheduledTime || Date.now()); },
} satisfies ExportedHandler<Env>;
