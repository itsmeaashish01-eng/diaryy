// The edition that lives inside Claude as a private page (an artifact).
//
// There is no Worker there. This file answers the same requests the Worker
// would, using the page's own database, so sync.ts doesn't know the
// difference. Everything written is already encrypted by then: Claude is an
// AI service, and the journal must not be readable by one.
//
// The database has no transactions. Each record carries a random mark, and
// if two devices write at the same moment the one that lost sees a mark it
// doesn't know at its next pull, merges, and writes again.

export const CLAUDE = import.meta.env.MODE === 'claude';

interface Snap { id: string; exists: boolean; data(): any; metadata: { fromCache: boolean } }
interface Ref { get(): Promise<Snap>; set(d: object): Promise<void>; delete(): Promise<void> }
interface Query { where(f: string, op: string, v: unknown): Query; orderBy(f: string): Query; limit(n: number): Query; get(): Promise<{ docs: Snap[]; metadata: { fromCache: boolean } }> }
interface Db { doc(p: string): Ref; collection(p: string): Query & { doc(id: string): Ref } }

export const capability = <T = any>(name: string): Promise<T | null> => {
  const c = (globalThis as any).claude;
  return c?.use ? c.use(name).catch(() => null) : Promise.resolve(null);
};

class Refusal extends Error { constructor(public status: number, m: string) { super(m); } }
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x) => x.toString(16).padStart(2, '0')).join('');

/** Busy is normal when a whole backup goes up at once: wait, and try again. */
async function patiently<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await f(); } catch (e) {
      const code = (e as { code?: string })?.code;
      if ((code === 'resource_exhausted' || code === 'unavailable') && i < 6) { await new Promise((r) => setTimeout(r, 400 * 2 ** i + Math.random() * 300)); continue; }
      if (code === 'quota_exceeded') throw new Refusal(507, 'The storage for this page is full.');
      if (code === 'invalid_argument') throw new Refusal(403, 'Claude didn’t allow this to be saved.');
      if (code) throw new Refusal(0, 'Claude’s storage can’t be reached right now.');
      throw e;
    }
  }
}

let place: Promise<{ db: Db; home: string }> | null = null;
function open() {
  place ??= (async () => {
    const [db, user] = await Promise.all([capability<Db>('db'), capability('user')]);
    const id = await user?.id();
    // Your own corner of the database: closed to anyone else, even if this page is ever shared.
    if (!db || !id) { place = null; throw new Refusal(0, 'Claude’s private storage isn’t available here. Open this page from your own Claude account.'); }
    return { db, home: `data/users/${id}` };
  })();
  return place;
}

interface Account { id: string; salt: string; hash: string; wrapped: string; recHash: string; recWrapped: string }
async function account(): Promise<{ ref: Ref; a: Account | null }> {
  const { db, home } = await open(), ref = db.doc(`${home}/account`);
  const s = await patiently(() => ref.get());
  // "Nothing" from a cache isn't an answer, and acting on it could overwrite the key to everything.
  if (!s.exists && s.metadata.fromCache) throw new Refusal(0, 'Claude’s storage can’t be reached right now.');
  return { ref, a: s.exists ? s.data() : null };
}

const PAGE = 400, OVERLAP = 3_600_000; // re-read the last hour, in case two devices' clocks disagree
const seen = new Map<string, { rev: number; mark: string }>();
const offerAgain = new Set<string>();

async function pull(since: number) {
  const { db, home } = await open(), col = db.collection(`${home}/account/records`);
  if (!since) seen.clear();
  const out: { rev: number; blob: string }[] = [], done = new Set<string>();
  let cursor = since, from = Math.max(0, since - OVERLAP);
  const take = (s: Snap) => {
    const d = s.data(); done.add(s.id);
    const was = seen.get(s.id);
    if (was?.mark === d.mark && !offerAgain.has(s.id)) return;
    seen.set(s.id, { rev: d.rev, mark: d.mark }); offerAgain.delete(s.id);
    out.push({ rev: d.rev, blob: d.blob });
  };
  for (;;) {
    const r = await patiently(() => col.where('at', '>=', from).orderBy('at').limit(PAGE).get());
    const fresh = r.docs.filter((s) => !done.has(s.id));
    fresh.forEach(take);
    const last = r.docs.at(-1)?.data().at ?? 0;
    if (!r.metadata.fromCache) cursor = Math.max(cursor, last);
    if (r.docs.length < PAGE || !fresh.length) break;
    from = last;
  }
  for (const oid of [...offerAgain]) {
    const s = await patiently(() => col.doc(oid).get());
    if (s.exists) take(s); else offerAgain.delete(oid);
  }
  return { docs: out, cursor, more: false };
}

async function push(changes: { oid: string; base: number; blob: string }[]) {
  const { db, home } = await open(), col = db.collection(`${home}/account/records`);
  const results: { oid: string; rev: number | null }[] = changes.map((c) => ({ oid: c.oid, rev: null }));
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let i = next++; i < changes.length; i = next++) {
      const c = changes[i]!, ref = col.doc(c.oid);
      const s = await patiently(() => ref.get());
      if (!s.exists && s.metadata.fromCache) throw new Refusal(0, 'Claude’s storage can’t be reached right now.');
      const rev = s.exists ? s.data().rev : 0;
      if (rev !== c.base) { seen.delete(c.oid); offerAgain.add(c.oid); continue; }
      const mark = crypto.randomUUID();
      await patiently(() => ref.set({ rev: rev + 1, mark, at: Date.now(), blob: c.blob }));
      seen.set(c.oid, { rev: rev + 1, mark });
      results[i]!.rev = rev + 1;
    }
  }));
  return { results };
}

export async function claudeApi(path: string, b: any, method: string): Promise<any> {
  const need = async (key: string, field: 'hash' | 'recHash', wrong: string) => {
    const { ref, a } = await account();
    if (!a || (await sha(key)) !== a[field]) throw new Refusal(401, a ? wrong : 'There’s no journal here yet. Create one first.');
    return { ref, a };
  };
  const [route, query] = path.split('?');
  switch (`${method} ${route}`) {
    case 'GET /auth/state': return { signupOpen: !(await account()).a, needsCode: false };
    case 'POST /auth/salt': return { salt: (await account()).a?.salt ?? 'AAAAAAAAAAAAAAAAAAAAAA' };
    case 'POST /auth/register': {
      const { ref, a } = await account();
      if (a) throw new Refusal(403, 'Your journal already exists. Open it with your password.');
      const id = crypto.randomUUID();
      await patiently(async () => ref.set({ id, salt: b.salt, hash: await sha(b.authKey), wrapped: b.wrapped, recHash: await sha(b.recAuth), recWrapped: b.recWrapped }));
      return { id };
    }
    case 'POST /auth/login': { const { a } = await need(b.authKey, 'hash', 'That password isn’t right.'); return { id: a.id, wrapped: a.wrapped }; }
    case 'POST /auth/recover': return { recWrapped: (await need(b.recAuth, 'recHash', 'That recovery code doesn’t match.')).a.recWrapped };
    case 'POST /auth/reset': {
      const { ref, a } = await need(b.recAuth, 'recHash', 'That recovery code doesn’t match.');
      await patiently(async () => ref.set({ ...a, salt: b.salt, hash: await sha(b.authKey), wrapped: b.wrapped }));
      return { id: a.id };
    }
    case 'POST /auth/wrapped': return { wrapped: (await need(b.authKey, 'hash', 'Your current password isn’t right.')).a.wrapped };
    case 'POST /auth/password': {
      const { ref, a } = await need(b.oldAuthKey, 'hash', 'Your current password isn’t right.');
      await patiently(async () => ref.set({ ...a, salt: b.salt, hash: await sha(b.authKey), wrapped: b.wrapped }));
      return { ok: true };
    }
    case 'POST /account/delete': {
      const { ref } = await need(b.authKey, 'hash', 'That password isn’t right.');
      const { db, home } = await open(), col = db.collection(`${home}/account/records`);
      for (;;) {
        const r = await patiently(() => col.limit(200).get());
        if (!r.docs.length) break;
        for (const d of r.docs) await patiently(() => col.doc(d.id).delete());
      }
      await patiently(() => ref.delete());
      return { ok: true };
    }
    case 'GET /sync': return pull(Number(new URLSearchParams(query).get('since')) || 0);
    case 'POST /sync': return push(b.changes);
    case 'GET /note': return { note: null };
    case 'PUT /reminders': return { ok: true }; // nothing here could send them
    case 'POST /auth/logout': seen.clear(); return { ok: true };
  }
  throw new Refusal(404, 'That isn’t available inside Claude.');
}
