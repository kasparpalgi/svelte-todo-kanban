/** @file scripts/sentry-sourcemaps.mjs */
// Uploads the client source maps to our self-hosted Sentry (#279), then deletes every `.map`
// from the deploy directory so none is ever served. vite.config.ts only emits hidden maps when
// this will upload them: SENTRY_AUTH_TOKEN set. A failed upload warns and the build carries on —
// Sentry being down must not block a deploy.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const OUT = '.svelte-kit/cloudflare';
const ASSETS = join(OUT, '_app/immutable');
const SENTRY_URL = 'https://sentry.servicehost.eu';
const ORG = 'todzz';
const PROJECT = 'todzz-app';

if (!existsSync(OUT)) process.exit(0);
if (existsSync('.env')) process.loadEnvFile('.env');

const maps = readdirSync(OUT, { recursive: true, encoding: 'utf8' }).filter((f) =>
	f.endsWith('.map')
);
if (maps.length === 0) process.exit(0);

const token = process.env.SENTRY_AUTH_TOKEN;
if (token && existsSync(ASSETS)) {
	/** @param {string[]} args */
	const cli = (...args) =>
		execFileSync('node_modules/.bin/sentry-cli', args, {
			stdio: 'inherit',
			env: { ...process.env, SENTRY_AUTH_TOKEN: token, SENTRY_URL }
		});
	try {
		cli('sourcemaps', 'inject', ASSETS);
		cli('sourcemaps', 'upload', '--org', ORG, '--project', PROJECT, ASSETS);
	} catch (err) {
		console.warn(
			`sentry-sourcemaps: upload failed, deploying without maps (${err instanceof Error ? err.message : err})`
		);
	}
}

for (const map of maps) rmSync(join(OUT, map));
console.log(`sentry-sourcemaps: removed ${maps.length} .map files from ${OUT}`);
