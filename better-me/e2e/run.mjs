// Runs the three end-to-end suites side by side; each has its own ports and database.
// Needs Playwright with Chromium for "app" and "look"; "server" needs neither.
//   npm run e2e            all three
//   npm run e2e -- server  just one
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const all = ['server', 'app', 'look'];
const picked = process.argv.slice(2);
if (picked.some((p) => !all.includes(p))) { console.error(`Choose from: ${all.join(', ')}`); process.exit(2); }
const codes = await Promise.all((picked.length ? picked : all).map((name) => new Promise((done) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, import.meta.url))], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  p.on('close', (code) => { console.log(`\n=== ${name}\n${out}`); done(code); });
})));
process.exit(codes.some(Boolean) ? 1 : 0);
