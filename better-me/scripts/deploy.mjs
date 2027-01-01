// Puts Better Me on your own Cloudflare account, start to finish:
// build, find or create the database, apply migrations, deploy, check it answers.
//
//   npm run deploy
//
// Signs in with `npx wrangler login`, or with CLOUDFLARE_API_TOKEN (and
// CLOUDFLARE_ACCOUNT_ID) from the environment. Safe to run again: it only
// ever creates a database when none has the name, and migrations run once each.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const NAME = 'better-me';
const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
// Beside wrangler.jsonc because Wrangler resolves paths from the config file.
const CONFIG = 'wrangler.deploy.jsonc';

const run = (cmd, args, { quiet = false } = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], env: { ...process.env, CI: '1' } });
  if (!quiet || r.status) process.stdout.write(r.stdout ?? '');
  if (r.status) {
    console.error(`\nStopped: "${cmd} ${args.join(' ')}" failed. Nothing after this step ran.`);
    process.exit(1);
  }
  return r.stdout;
};
const wrangler = (args, o) => run('npx', ['wrangler', ...args], o);
const findDb = () => {
  const out = wrangler(['d1', 'list', '--json'], { quiet: true });
  return JSON.parse(out.slice(out.indexOf('['))).find((d) => d.name === NAME)?.uuid;
};

run('npm', ['run', 'build']);

let id = findDb();
if (!id) {
  console.log('Creating the database…');
  wrangler(['d1', 'create', NAME], { quiet: true });
  id = findDb();
}
if (!id) { console.error('The database was created but Cloudflare does not list it yet. Run this again in a minute.'); process.exit(1); }

const source = readFileSync('wrangler.jsonc', 'utf8');
if (!source.includes(PLACEHOLDER)) { console.error('wrangler.jsonc no longer has the placeholder database_id.'); process.exit(1); }
writeFileSync(CONFIG, source.replace(PLACEHOLDER, id));
let url;
try {
  // Before the code: a new table nobody reads is harmless, code reading a missing one isn't.
  wrangler(['d1', 'migrations', 'apply', NAME, '--remote', '-c', CONFIG]);
  url = wrangler(['deploy', '-c', CONFIG]).match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
} finally {
  rmSync(CONFIG, { force: true });
}

if (!url) { console.log('\nDeployed. The address is in your Cloudflare dashboard, under Workers & Pages.'); process.exit(0); }
for (let i = 0; i < 12; i++) {
  const ok = await fetch(`${url}/api/health`).then((r) => r.ok, () => false);
  if (ok) {
    console.log(`\nBetter Me is live at ${url}\nOpen it now and create your account: the first person to sign up owns it, and sign-up closes after that.`);
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 5000)); // a new workers.dev name takes a moment to appear
}
console.error(`\nDeployed to ${url}, but it has not answered yet. A first deployment can take a few minutes; try opening it.`);
process.exit(1);
