// Starts the real Worker (workerd + D1) on a throwaway database, and a
// pretend push service that decrypts messages the way a phone would.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createECDH, createHmac, createDecipheriv, createPublicKey, randomBytes, verify } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };

export async function startWorker(port, vars = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'better-me-'));
  const bin = join(root, 'node_modules/.bin/wrangler');
  execFileSync(bin, ['d1', 'migrations', 'apply', 'better-me', '--local', '--persist-to', dir], { cwd: root, env, stdio: 'pipe' });
  const p = spawn(bin, ['dev', '--port', String(port), '--inspector-port', String(port + 1000), '--persist-to', dir, '--test-scheduled',
    ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: root, env, detached: true });
  let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  const base = `http://localhost:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* not yet */ }
    if (i > 120) throw new Error('worker did not start\n' + log);
    await new Promise((r) => setTimeout(r, 250));
  }
  return {
    base, dir, log: () => log,
    /** Runs the every-minute job as if it were `ms`. */
    tick: async (ms) => { const r = await fetch(`${base}/cdn-cgi/handler/scheduled?cron=*+*+*+*+*&time=${ms}`); if (!r.ok) throw new Error('tick ' + r.status + (await r.text())); },
    stop: () => { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* gone */ } rmSync(dir, { recursive: true, force: true }); },
  };
}

const unb = (s) => Buffer.from(s, 'base64url');
const hkdf = (salt, ikm, info, n) => createHmac('sha256', createHmac('sha256', salt).update(ikm).digest()).update(info).update(Buffer.from([1])).digest().subarray(0, n);

export function startPushService(port) {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const auth = randomBytes(16), got = [];
  const svc = { status: 201, got, origin: `http://localhost:${port}` };
  const server = createServer((req, res) => {
    const parts = [];
    req.on('data', (d) => parts.push(d)).on('end', () => {
      if (svc.status < 300) {
        const b = Buffer.concat(parts), salt = b.subarray(0, 16), pub = b.subarray(21, 21 + b[20]), body = b.subarray(21 + b[20]);
        const ikm = hkdf(auth, ua.computeSecret(pub), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), pub]), 32);
        const d = createDecipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
        d.setAuthTag(body.subarray(-16));
        const plain = Buffer.concat([d.update(body.subarray(0, -16)), d.final()]);
        const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(req.headers.authorization);
        const [h, c, s] = jwt.split('.'), pk = unb(k);
        const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pk.subarray(1, 33).toString('base64url'), y: pk.subarray(33).toString('base64url') }, format: 'jwk' });
        got.push({ path: req.url, msg: JSON.parse(plain.subarray(0, plain.lastIndexOf(2))), ttl: req.headers.ttl, k, claims: JSON.parse(unb(c)),
          signed: verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, unb(s)) });
      }
      res.writeHead(svc.status).end();
    });
  }).listen(port);
  svc.subscription = (name = 'phone') => ({ endpoint: `${svc.origin}/${name}`, keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } });
  svc.stop = () => server.close();
  return svc;
}

export function checker(title) {
  let pass = 0; const fails = [];
  const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fails.push(name); console.log('  FAIL ' + name + (detail !== '' ? '  ' + JSON.stringify(detail) : '')); } };
  return { ok, eq: (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b }), end: () => { console.log(`${title}: ${pass} passed, ${fails.length} failed`); return fails.length; } };
}
