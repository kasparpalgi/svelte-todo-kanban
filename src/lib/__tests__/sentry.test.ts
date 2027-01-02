// The browser's reports: grouped by message, without dropped connections (#291).
import { expect, it, vi } from 'vitest';
import { captureMessage, init } from '../sentryClient';
import { reportLog, sentry } from '../sentry';

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_SENTRY_DSN: 'https://k@sentry.test/1' } }));
vi.mock('$env/static/public', () => ({ PUBLIC_APP_ENV: 'production' }));
vi.mock('../sentryClient', () => ({
	captureException: vi.fn(),
	captureMessage: vi.fn(),
	init: vi.fn(),
	logger: { warn: vi.fn() }
}));

it('groups messages by what they say', async () => {
	reportLog({ level: 'error', component: 'api/call', message: 'getMe failed (503)' });
	await sentry();
	await Promise.resolve();
	expect(captureMessage).toHaveBeenCalledWith(
		'[api/call] getMe failed (503)',
		expect.objectContaining({ fingerprint: ['api/call', 'getMe failed (503)'] })
	);
});

it('drops lost connections, keeps bugs and missing chunks', async () => {
	await sentry();
	const beforeSend = vi.mocked(init).mock.calls[0][0]!.beforeSend!;
	const sent = (message: string) =>
		beforeSend({ type: undefined }, { originalException: new TypeError(message) }) !== null;

	expect(sent('Failed to fetch (www.todzz.eu)')).toBe(false);
	expect(sent('Load failed')).toBe(false);
	expect(sent('Invalid language tag: xx')).toBe(true);
	expect(sent('Failed to fetch dynamically imported module: /_app/5.js')).toBe(true);
	expect(sent('Importing a module script failed.')).toBe(true);
});
