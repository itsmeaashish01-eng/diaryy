// Web Push without a library: RFC 8291 message encryption and RFC 8292
// (VAPID) signing on WebCrypto, which is all a Worker has.

export interface Sub { endpoint: string; p256dh: string; auth: string }
export interface Vapid { publicKey: string; privateJwk: JsonWebKey }

const enc = new TextEncoder();
export const b64u = (b: ArrayBuffer | Uint8Array) => {
  let s = '';
  for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, key, len * 8));
}

const P256 = { name: 'ECDH', namedCurve: 'P-256' };

export async function encrypt(sub: Sub, text: string): Promise<Uint8Array> {
  const uaPub = unb64u(sub.p256dh);
  const pair = await crypto.subtle.generateKey(P256, true, ['deriveBits']) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPub, P256, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as any, pair.privateKey, 256));
  const ikm = await hkdf(unb64u(sub.auth), shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key,
    concat(enc.encode(text), new Uint8Array([2])) as BufferSource));
  const head = new Uint8Array(21);
  head.set(salt);
  new DataView(head.buffer).setUint32(16, 4096);
  head[20] = asPub.length;
  return concat(head, asPub, body);
}

export async function makeVapid(): Promise<Vapid> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return {
    publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer),
    privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey,
  };
}

export async function vapidHeader(v: Vapid, endpoint: string, subject: string, now = Date.now()) {
  const part = (o: object) => b64u(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject,
  })}`;
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.publicKey}`;
}

// A subscription is a URL this server will POST to, so only the browsers'
// own push services are accepted.
const HOSTS = [/^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /^fcm\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export function allowedEndpoint(url: string, testOrigin?: string) {
  try {
    const u = new URL(url);
    if (testOrigin && u.origin === testOrigin) return true;
    return u.protocol === 'https:' && !u.port && HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}

export async function send(v: Vapid, sub: Sub, payload: object, subject: string, ttl = 2700) {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(v, sub.endpoint, subject),
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
      TTL: String(ttl), Urgency: 'high',
    },
    body: await encrypt(sub, JSON.stringify(payload)) as BodyInit,
  });
  return { status: res.status, text: res.ok ? '' : (await res.text()).slice(0, 200) };
}
