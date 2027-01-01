// localStorage that can't throw. Inside Claude the app runs in a frame, and
// some browsers refuse storage there; then this lasts as long as the page.

const memory = new Map<string, string>();
const real = (() => { try { const s = globalThis.localStorage; s?.getItem('x'); return s ?? null; } catch { return null; } })();

export const ls = {
  get: (k: string) => { try { return real ? real.getItem(k) : memory.get(k) ?? null; } catch { return null; } },
  /** May throw when full, so a caller can tell. */
  set: (k: string, v: string) => { if (real) real.setItem(k, v); else memory.set(k, v); },
  remove: (k: string) => { if (real) real.removeItem(k); else memory.delete(k); },
  keys: () => (real ? Object.keys(real) : [...memory.keys()]),
};
