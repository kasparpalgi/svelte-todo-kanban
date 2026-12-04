/** @file scripts/worker-exports.mjs */
// Runs after `vite build`. adapter-cloudflare writes .svelte-kit/cloudflare/_worker.js with
// only a default export and has no option for more (Durable Objects are "not currently
// supported", SvelteKit 2.43 docs), so this appends the Hub class (#278). Wrangler bundles
// the TypeScript file when it deploys. A Vercel build has no _worker.js: nothing to do.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const worker = '.svelte-kit/cloudflare/_worker.js';
const line = "export { Hub } from '../../src/lib/server/live/hub.ts';\n";

if (!existsSync(worker)) {
	console.log(`[worker-exports] no ${worker}: not a Cloudflare build, skipped`);
} else if (!readFileSync(worker, 'utf8').includes(line)) {
	appendFileSync(worker, `\n${line}`);
	console.log(`[worker-exports] ${worker} now exports Hub`);
}
