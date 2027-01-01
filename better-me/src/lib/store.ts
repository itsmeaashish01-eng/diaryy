// Every record lives here first, on the device, and the server second.
//
// A record is a flat map of fields, each with the time it was last written.
// Two devices that edited the same day offline are merged field by field,
// newest wins, so a habit ticked on the phone and a reflection typed on the
// Mac both survive.

import { useSyncExternalStore } from 'react';
import { CLAUDE } from './claude.ts';
import { ls } from './ls.ts';

export type Value = string | number | boolean | null | Value[] | { [k: string]: Value };
export type Fields = Record<string, [Value, number]>;
export interface Doc { id: string; f: Fields; rev: number; dirty: boolean }

const DB = 'better-me';
let db: IDBDatabase | null = null;
const docs = new Map<string, Doc>();
const meta = new Map<string, any>();
const listeners = new Set<() => void>();
let version = 0;
let onDirty: () => void = () => {};
export const whenDirty = (fn: () => void) => { onDirty = fn; };

const channel = typeof BroadcastChannel !== 'undefined' && typeof window !== 'undefined' ? new BroadcastChannel('better-me') : null;

const wrap = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function openStore() {
  db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }).catch((e) => {
    // A frame inside Claude may be refused storage. The copy that lasts is
    // the synced one there, so carry on in memory. Anywhere else, stop.
    if (!CLAUDE) throw e;
    return null;
  });
  if (!db) return;
  await reload();
  await replay();
  channel?.addEventListener('message', () => { void reload(); });
  // Ask the browser not to evict the journal when space runs low.
  void navigator.storage?.persist?.().catch(() => {});
}

async function reload() {
  const tx = db!.transaction(['docs', 'meta']);
  const [all, keys, vals] = await Promise.all([
    wrap(tx.objectStore('docs').getAll() as IDBRequest<Doc[]>), wrap(tx.objectStore('meta').getAllKeys()), wrap(tx.objectStore('meta').getAll()),
  ]);
  docs.clear(); meta.clear();
  for (const d of all) docs.set(d.id, d);
  keys.forEach((k, i) => meta.set(String(k), vals[i]));
  changed();
}

const changed = () => { version++; listeners.forEach((l) => l()); };

// IndexedDB can't finish a write while the app is being closed, which is
// exactly when the last sentence gets saved. So each change is also noted in
// localStorage, which is immediate, until the real write is confirmed.
const NOTE = 'bm-unsaved:';
const note = (d: Doc) => { try { ls.set(NOTE + d.id, JSON.stringify(d.f)); } catch { /* full: the main write still runs */ } };
const unnote = (d: Doc) => { if (docs.get(d.id)?.f === d.f) ls.remove(NOTE + d.id); };
async function replay() {
  for (const k of ls.keys().filter((x) => x.startsWith(NOTE))) {
    try { await absorb([{ id: k.slice(NOTE.length), f: JSON.parse(ls.get(k)!), rev: 0 }]); } catch { continue; }
    ls.remove(k);
  }
}

let failing = false;
export const storageFailing = () => failing;

function persist(list: Doc[]) {
  if (!db) return Promise.resolve();
  return new Promise<void>((ok, no) => {
    const tx = db!.transaction('docs', 'readwrite');
    for (const d of list) tx.objectStore('docs').put(d);
    tx.oncomplete = () => { failing = false; channel?.postMessage(1); ok(); };
    tx.onerror = tx.onabort = () => { failing = true; changed(); no(tx.error); };
  });
}

export const getMeta = <T>(k: string): T | undefined => meta.get(k);
export async function setMeta(k: string, v: unknown) {
  if (v === undefined) meta.delete(k); else meta.set(k, v);
  if (!db) { changed(); return; }
  const s = db!.transaction('meta', 'readwrite').objectStore('meta');
  if (v === undefined) await wrap(s.delete(k)); else await wrap(s.put(v, k));
  changed();
}

// ---- reading

export const getDoc = (id: string) => docs.get(id);
export const allDocs = () => [...docs.values()];
export const field = <T = Value>(id: string, key: string): T | undefined => docs.get(id)?.f[key]?.[0] as T | undefined;

export type Row = { id: string; [k: string]: any };
export function row(id: string): Row | undefined {
  const d = docs.get(id);
  if (!d || d.f._del?.[0]) return undefined;
  const o: Row = { id };
  for (const k in d.f) o[k] = d.f[k]![0];
  return o;
}
/** Records of one kind, such as every 'read:' session. Deleted ones are left out. */
export function rows(prefix: string): Row[] {
  const out: Row[] = [];
  for (const id of docs.keys()) if (id.startsWith(prefix)) { const r = row(id); if (r) out.push(r); }
  return out;
}

export function useStore(): number {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version);
}
export const storeVersion = () => version;

// ---- writing

export function put(id: string, patch: Record<string, Value>): Promise<void> {
  const old = docs.get(id);
  const f: Fields = { ...old?.f };
  const now = Date.now();
  let touched = false;
  for (const [k, v] of Object.entries(patch)) {
    const was = f[k];
    if (was && JSON.stringify(was[0]) === JSON.stringify(v)) continue;
    // Always move forward, even if this device's clock has been set back.
    f[k] = [v, Math.max(now, (was?.[1] ?? 0) + 1)];
    touched = true;
  }
  if (!touched) return Promise.resolve();
  const d: Doc = { id, f, rev: old?.rev ?? 0, dirty: true };
  docs.set(id, d);
  note(d);
  changed();
  onDirty();
  return persist([d]).then(() => unnote(d)).catch((e) => console.error('save failed', e));
}
export const add = (prefix: string, v: Record<string, Value>) => {
  const id = prefix + crypto.randomUUID();
  void put(id, { ...v, at: Date.now() });
  return id;
};
export const remove = (id: string) => put(id, { _del: true });
export const restore = (id: string) => put(id, { _del: false });

export function mergeFields(a: Fields, b: Fields): Fields {
  const out: Fields = { ...a };
  for (const k in b) {
    const x = out[k], y = b[k]!;
    // On an exact tie both devices must pick the same side.
    if (!x || y[1] > x[1] || (y[1] === x[1] && JSON.stringify(y[0]) > JSON.stringify(x[0]))) out[k] = y;
  }
  return out;
}
const sameFields = (a: Fields, b: Fields) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => b[k] && a[k]![1] === b[k]![1] && JSON.stringify(a[k]![0]) === JSON.stringify(b[k]![0]));
};

/** Fold in records from the server (rev set) or from a backup file (rev 0). */
export async function absorb(list: { id: string; f: Fields; rev: number }[]) {
  const out: Doc[] = [];
  for (const r of list) {
    const old = docs.get(r.id);
    const f = old ? mergeFields(old.f, r.f) : r.f;
    const d: Doc = r.rev
      ? { id: r.id, f, rev: r.rev, dirty: !sameFields(f, r.f) }
      : { id: r.id, f, rev: old?.rev ?? 0, dirty: old ? old.dirty || !sameFields(f, old.f) : true };
    docs.set(r.id, d);
    out.push(d);
  }
  if (out.length) { changed(); await persist(out); }
  if (out.some((d) => d.dirty)) onDirty(); // from a backup, or merged: others need it
}

/** The server has this exact version. Edits made meanwhile stay queued. */
export async function acknowledge(sent: Doc, rev: number) {
  const cur = docs.get(sent.id);
  if (!cur) return;
  const d: Doc = { ...cur, rev, dirty: cur.f !== sent.f };
  docs.set(d.id, d);
  await persist([d]);
  changed();
}
export async function resetRevs(ids?: string[]) {
  const list = (ids ? ids.map((i) => docs.get(i)!).filter(Boolean) : allDocs()).map((d) => ({ ...d, rev: 0, dirty: true }));
  for (const d of list) docs.set(d.id, d);
  if (list.length) await persist(list);
}

export async function wipe() {
  docs.clear(); meta.clear();
  for (const k of ls.keys().filter((x) => x.startsWith('bm-'))) ls.remove(k);
  if (!db) { changed(); return; }
  const tx = db!.transaction(['docs', 'meta'], 'readwrite');
  tx.objectStore('docs').clear(); tx.objectStore('meta').clear();
  await new Promise<void>((ok) => { tx.oncomplete = () => ok(); });
  channel?.postMessage(1);
  changed();
}
