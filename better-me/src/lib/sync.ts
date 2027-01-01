// Talks to the server: account, encrypted sync, push registration.
// Nothing in the app waits for this file; offline, it simply tries later.

import { CLAUDE, claudeApi } from './claude.ts';
import { createDataKey, fromPassword, fromRecovery, newRecoveryCode, newSalt, openJson, opaqueId, rewrap, sealJson, unwrap, type DataKeys } from './crypto.ts';
import { absorb, acknowledge, allDocs, getMeta, resetRevs, setMeta, whenDirty, wipe } from './store.ts';
import { reminderPayload } from './reminderPayload.ts';

export class ApiError extends Error { constructor(public status: number, m: string) { super(m); } }

export async function api<T = any>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  if (CLAUDE) {
    try { return await claudeApi(path, body, method); } catch (e) { throw typeof (e as any)?.status === 'number' ? new ApiError((e as any).status, (e as Error).message) : e; }
  }
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method, credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw new ApiError(0, 'You’re offline. This needs a connection.'); }
  const data: any = await res.json().catch(() => null);
  if (!data) throw new ApiError(res.status, 'The server isn’t reachable right now.');
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong.');
  return data;
}

export interface Account { id: string; email: string }
export const account = () => getMeta<Account>('account');
export const localOnly = () => !!getMeta('localOnly');

async function adopt(acc: Account, keys: DataKeys, verifier: { salt: string; hash: string }) {
  // A different account on a device that already holds someone's journal
  // would mix the two. Same account, or a local-only journal, is merged in.
  await resetRevs();
  await setMeta('keys', keys);
  await setMeta('verifier', verifier);
  await setMeta('cursor', 0);
  await setMeta('localOnly', undefined);
  await setMeta('signedOut', undefined);
  await setMeta('account', acc);
  void sync();
}
const hash = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, '0')).join('');

export async function register(email: string, password: string, code: string) {
  const salt = newSalt(), recovery = newRecoveryCode();
  const [p, r] = await Promise.all([fromPassword(password, salt), fromRecovery(recovery)]);
  const d = await createDataKey([p.wrapKey, r.wrapKey]);
  const { id } = await api('/auth/register', { email, salt, code, authKey: p.authKey, wrapped: d.wrapped[0], recAuth: r.authKey, recWrapped: d.wrapped[1] });
  // The caller shows the code before the app opens, so adoption waits.
  return { recovery, finish: async () => adopt({ id, email: email.trim().toLowerCase() }, d.keys, { salt, hash: await hash(p.authKey) }) };
}

export async function login(email: string, password: string) {
  const { salt } = await api('/auth/salt', { email });
  const p = await fromPassword(password, salt);
  const { id, wrapped } = await api('/auth/login', { email, authKey: p.authKey });
  await adopt({ id, email: email.trim().toLowerCase() }, await unwrap(wrapped, p.wrapKey), { salt, hash: await hash(p.authKey) });
}

export async function recover(email: string, code: string, password: string) {
  const r = await fromRecovery(code);
  const { recWrapped } = await api('/auth/recover', { email, recAuth: r.authKey });
  const salt = newSalt(), p = await fromPassword(password, salt);
  const d = await rewrap(recWrapped, r.wrapKey, p.wrapKey);
  const { id } = await api('/auth/reset', { email, recAuth: r.authKey, salt, authKey: p.authKey, wrapped: d.wrapped });
  await adopt({ id, email: email.trim().toLowerCase() }, d.keys, { salt, hash: await hash(p.authKey) });
}

export async function changePassword(oldPw: string, newPw: string) {
  const acc = account()!;
  const old = await fromPassword(oldPw, (await api('/auth/salt', { email: acc.email })).salt);
  const { wrapped } = await api('/auth/wrapped', { authKey: old.authKey });
  const salt = newSalt(), p = await fromPassword(newPw, salt);
  const d = await rewrap(wrapped, old.wrapKey, p.wrapKey);
  await api('/auth/password', { oldAuthKey: old.authKey, salt, authKey: p.authKey, wrapped: d.wrapped });
  await setMeta('verifier', { salt, hash: await hash(p.authKey) });
}

/** Checks the password without a connection, for the app lock. */
export async function checkPassword(pw: string) {
  const v = getMeta<{ salt: string; hash: string }>('verifier');
  return !!v && (await hash((await fromPassword(pw, v.salt)).authKey)) === v.hash;
}

export async function logout() {
  await dropPush().catch(() => {});
  await api('/auth/logout', {}).catch(() => {});
  await wipe();
}
export async function deleteAccount(pw: string) {
  const { salt } = await api('/auth/salt', { email: account()!.email });
  await api('/account/delete', { authKey: (await fromPassword(pw, salt)).authKey });
  await wipe();
}

// ---- sync

export type SyncState = { status: 'idle' | 'syncing' | 'offline' | 'error' | 'signin'; message?: string };
let state: SyncState = { status: 'idle' };
const watchers = new Set<() => void>();
const say = (s: SyncState) => { state = s; watchers.forEach((w) => w()); };
export const syncState = () => state;
export const watchSync = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };

let running: Promise<void> | null = null, again = false, timer: any;

export function sync(): Promise<void> {
  if (!account()) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; say({ status: 'syncing' }); await once(); } while (again);
      await setMeta('syncedAt', Date.now());
      say({ status: 'idle' });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) say({ status: 'signin', message: 'Please sign in again to keep syncing. Nothing is lost.' });
      else if (e instanceof ApiError && e.status === 0) say({ status: 'offline' });
      else { console.error('sync', e); say({ status: 'error', message: e instanceof Error ? e.message : String(e) }); }
    } finally { running = null; }
  })();
  return running;
}

async function pull(keys: DataKeys) {
  for (;;) {
    const r = await api<{ docs: { rev: number; blob: string }[]; cursor: number; more: boolean }>(`/sync?since=${getMeta('cursor') ?? 0}`);
    await absorb(await Promise.all(r.docs.map(async (d) => ({ ...(await openJson(keys, d.blob)) as { id: string; f: any }, rev: d.rev }))));
    if (r.docs.length) await setMeta('cursor', r.cursor);
    if (!r.more) return;
  }
}

async function once() {
  const keys = getMeta<DataKeys>('keys')!;
  await pull(keys);
  for (let round = 0; round < 6; round++) {
    const dirty = allDocs().filter((d) => d.dirty).slice(0, 40);
    if (!dirty.length) break;
    const changes = await Promise.all(dirty.map(async (d) => ({ oid: await opaqueId(keys, d.id), base: d.rev, blob: await sealJson(keys, { id: d.id, f: d.f }) })));
    const { results } = await api<{ results: { rev: number | null }[] }>('/sync', { changes });
    const refused = [];
    for (let i = 0; i < dirty.length; i++) {
      const rev = results[i]!.rev;
      if (rev) { await acknowledge(dirty[i]!, rev); round = 0; } else refused.push(dirty[i]!);
    }
    if (refused.length) {
      await pull(keys); // someone else wrote first: merge, then offer again
      const stuck = refused.filter((d) => allDocs().find((x) => x.id === d.id)?.rev === d.rev && d.rev > 0);
      if (stuck.length) await resetRevs(stuck.map((d) => d.id)); // the server lost it; send it afresh
    }
  }
  const payload = reminderPayload(), sig = JSON.stringify(payload);
  if (getMeta('remindersSent') !== sig) { await api('/reminders', payload, 'PUT'); await setMeta('remindersSent', sig); }
}

export function startSync() {
  whenDirty(() => { clearTimeout(timer); timer = setTimeout(() => void sync(), 1500); });
  addEventListener('online', () => void sync());
  addEventListener('offline', () => say({ status: 'offline' }));
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); void sync(); });
  setInterval(() => { if (!document.hidden) void sync(); }, 60_000);
  void sync();
  if (account()) void refreshPush();
}

// ---- push

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const label = () => (isIOS() ? 'iPhone or iPad' : /Mac/.test(navigator.platform) ? 'Mac' : 'This device') + (isStandalone() ? ' app' : ' browser');

export async function enablePush() {
  if (!account()) throw new Error('Reminders are sent by the server, so they need an account.');
  if (!pushSupported()) throw new Error(isIOS() ? 'On iPhone, first add Better Me to your Home Screen and open it from there.' : 'This browser doesn’t support notifications.');
  // Must be the first await: iOS only allows the prompt right after a tap.
  const ok = await Notification.requestPermission();
  if (ok !== 'granted') throw new Error('Notifications are turned off for Better Me. You can allow them in your device settings.');
  await subscribe();
  await sync();
}
async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api('/push/subscribe', { subscription: sub.toJSON(), label: label() });
  await setMeta('push', true);
}
/** Push registrations quietly expire, so renew it whenever the app opens. */
async function refreshPush() {
  if (getMeta('push') && pushSupported() && Notification.permission === 'granted') await subscribe().catch(() => {});
}
export async function dropPush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) { await api('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  await setMeta('push', undefined);
}
