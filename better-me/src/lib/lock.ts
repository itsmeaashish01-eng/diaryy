// Face ID or Touch ID on opening the app, through the device's own passkey
// prompt. This keeps someone holding your unlocked phone out of the journal.
// It is a door, not a second layer of encryption: the phone's passcode is
// what protects the data on disk.

import { b64u, unb64u } from './crypto.ts';
import { ls } from './ls.ts';
import { getMeta, setMeta } from './store.ts';

const LAST = 'bm-active';
export const GRACE_MS = 2 * 60_000;
export const lockOn = () => !!getMeta('lock');
export const markActive = () => ls.set(LAST, String(Date.now()));
export const shouldLock = () => lockOn() && Date.now() - Number(ls.get(LAST) ?? 0) > GRACE_MS;

export async function lockAvailable() {
  return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));
}
export async function enableLock(name: string) {
  const c = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Better Me' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Better Me lock', displayName: name || 'Better Me' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!c) throw new Error('That didn’t complete. The lock is still off.');
  markActive();
  await setMeta('lock', b64u(c.rawId));
}
export async function unlock() {
  const c = (await navigator.credentials.get({
    publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64u(getMeta<string>('lock')!) }], userVerification: 'required', timeout: 60_000 },
  })) as PublicKeyCredential | null;
  const flags = c && new Uint8Array((c.response as AuthenticatorAssertionResponse).authenticatorData)[32]!;
  if (!flags || !(flags & 4)) throw new Error('Couldn’t confirm it’s you.');
  markActive();
}
