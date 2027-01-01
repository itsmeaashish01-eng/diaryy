// Keys and ciphers. The password never leaves the device: PBKDF2 stretches
// it, and HKDF splits the result into one half that proves who you are to
// the server and another that unlocks the data key. The server only ever
// sees the first half, so it cannot read a journal it is storing.

const enc = new TextEncoder(), dec = new TextDecoder();
type Bytes = Uint8Array<ArrayBuffer>;

export const b64u = (b: ArrayBuffer | Uint8Array) => {
  let s = '';
  for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string): Bytes => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const ITERATIONS = 600_000;

async function split(master: Bytes) {
  const k = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const how = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info) });
  return {
    authKey: b64u(await crypto.subtle.deriveBits(how('better-me auth'), k, 256)),
    wrapKey: await crypto.subtle.deriveKey(how('better-me wrap'), k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  };
}

export async function fromPassword(password: string, salt: string, iterations = ITERATIONS) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return split(new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, k, 256)));
}

// Crockford-style alphabet: no I, L, O or U to misread off paper.
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newRecoveryCode() {
  const r = random(24);
  return Array.from(r, (x) => ALPHA[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
}
export const fromRecovery = (code: string) => {
  const clean = code.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return crypto.subtle.digest('SHA-256', enc.encode('better-me recovery ' + clean)).then((d) => split(new Uint8Array(d)));
};

export const newSalt = () => b64u(random(16));

async function seal(key: CryptoKey, data: Bytes) {
  const iv = random(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return b64u(out);
}
async function open(key: CryptoKey, sealed: string) {
  const b = unb64u(sealed);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)));
}

export interface DataKeys { aes: CryptoKey; mac: CryptoKey }

/** Non-extractable once imported: script on the page can use them, not copy them. */
async function importData(raw: Bytes): Promise<DataKeys> {
  return {
    aes: await crypto.subtle.importKey('raw', raw.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    mac: await crypto.subtle.importKey('raw', raw.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  };
}

export async function createDataKey(wrapKeys: CryptoKey[]) {
  const raw = random(64);
  return { keys: await importData(raw), wrapped: await Promise.all(wrapKeys.map((k) => seal(k, raw))) };
}
export const unwrap = async (wrapped: string, k: CryptoKey) => importData(await open(k, wrapped));
export const rewrap = async (wrapped: string, from: CryptoKey, to: CryptoKey) => {
  const raw = await open(from, wrapped);
  return { keys: await importData(raw), wrapped: await seal(to, raw) };
};

export const sealJson = (k: DataKeys, v: unknown) => seal(k.aes, enc.encode(JSON.stringify(v)));
export const openJson = async (k: DataKeys, s: string) => JSON.parse(dec.decode(await open(k.aes, s)));
export const opaqueId = async (k: DataKeys, id: string) => b64u(await crypto.subtle.sign('HMAC', k.mac, enc.encode(id)));
