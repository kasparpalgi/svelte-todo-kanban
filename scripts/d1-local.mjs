// Fills the local D1 that `vite dev` and `vite preview` (and so the local e2e run) read with a
// copy of `todzz-staging` (#235). Run it once per machine, and again for fresh data:
//   npm run db:local
// It replaces .wrangler/state's D1, so local changes are lost. The export creates `accounts`
// before `users`, which `wrangler d1 execute` refuses with foreign keys on, so node:sqlite
// loads it into wrangler's local SQLite file with them off.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import 'dotenv/config';

const env = (name) => (process.env[name] ?? '').replace(/[\r"']/g, '').trim();
// wrangler reads CLOUDFLARE_*; this repo's .env spells them CLOUDFARE_*.
process.env.CLOUDFLARE_API_TOKEN ||= env('CLOUDFARE_API_TOKEN');
process.env.CLOUDFLARE_ACCOUNT_ID ||= env('CLOUDFARE_ACCOUNT_ID');

const dump = '.wrangler/staging.sql';
const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
const wrangler = (...args) =>
	execFileSync('npx', ['wrangler', ...args], {
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});

mkdirSync('.wrangler', { recursive: true }); // missing in a fresh worktree
wrangler('d1', 'export', 'todzz-staging', '--env', 'staging', '--remote', '--output', dump);
rmSync('.wrangler/state/v3/d1', { recursive: true, force: true });
wrangler('d1', 'execute', 'todzz', '--local', '--command', 'SELECT 1'); // creates the file

const file = readdirSync(dir).find((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
const db = new DatabaseSync(`${dir}/${file}`);
db.exec('PRAGMA foreign_keys = OFF');
db.exec(readFileSync(dump, 'utf8'));
const { n } = db.prepare('SELECT count(*) AS n FROM users').get();
db.close();
rmSync(dump);
console.log(`Local D1 ready: ${n} users from todzz-staging.`);
