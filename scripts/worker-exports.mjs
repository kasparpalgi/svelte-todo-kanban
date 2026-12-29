/** @file scripts/worker-exports.mjs */
// Runs after `vite build`. adapter-cloudflare writes .svelte-kit/cloudflare/_worker.js with
// only a default export and has no option for more (Durable Objects are "not currently
// supported", SvelteKit 2.43 docs), so this appends the Hub class (#278). Wrangler bundles
// the TypeScript file when it deploys. A Vercel build has no _worker.js: nothing to do.
// Also the cron's `scheduled` handler (#292): it calls the runner op `requeueStuck` in this same
// Worker, not over the network, with the token the op already checks.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const worker = '.svelte-kit/cloudflare/_worker.js';
const line = `export { Hub } from '../../src/lib/server/live/hub.ts';
worker_default.scheduled = async (_event, env, ctx) => {
	const res = await worker_default.fetch(
		new Request('https://www.todzz.eu/api/runner/requeueStuck', {
			method: 'POST',
			headers: { authorization: 'Bearer ' + env.RUNNER_API_TOKEN, 'content-type': 'application/json' },
			body: '{}'
		}),
		env,
		ctx
	);
	const body = await res.text();
	console.log('[cron] requeueStuck', res.status, body.slice(0, 200));
	if (!res.ok) throw new Error('requeueStuck answered ' + res.status);
};
`;

if (!existsSync(worker)) {
	console.log(`[worker-exports] no ${worker}: not a Cloudflare build, skipped`);
} else if (!readFileSync(worker, 'utf8').includes('worker_default')) {
	throw new Error(
		'[worker-exports] adapter-cloudflare renamed worker_default: the cron has no handler'
	);
} else if (!readFileSync(worker, 'utf8').includes(line)) {
	appendFileSync(worker, `\n${line}`);
	console.log(`[worker-exports] ${worker} now exports Hub and runs the cron`);
}
