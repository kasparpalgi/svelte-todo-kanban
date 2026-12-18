/** @file src/routes/api/runner/__tests__/live.test.ts */
// The runner's socket (#282): the bearer token gets the `runners` channel and nothing else.
import { describe, expect, it, vi } from 'vitest';

const TOKEN = 'r'.repeat(40);
vi.mock('$env/dynamic/private', () => ({ env: { RUNNER_API_TOKEN: TOKEN } }));
// Not `vite dev`, whose Hub binding cannot run the class.
vi.mock('$app/environment', () => ({ browser: false, dev: false, building: false, version: '1' }));

const { GET } = await import('../live/+server');

async function connect(headers: Record<string, string>, hub = vi.fn()) {
	const platform = { env: { HUB: { idFromName: () => 'id', get: () => ({ fetch: hub }) } } };
	const request = new Request('http://x/api/runner/live', { headers });
	return { res: await GET({ request, platform } as never), hub };
}

const authorization = `Bearer ${TOKEN}`;

describe('GET /api/runner/live', () => {
	it('refuses a wrong token and a plain request, before the Hub', async () => {
		const wrong = await connect({ authorization: 'Bearer nope', upgrade: 'websocket' });
		expect(wrong.res.status).toBe(401);
		const plain = await connect({ authorization });
		expect(plain.res.status).toBe(426);
		expect(wrong.hub).not.toHaveBeenCalled();
		expect(plain.hub).not.toHaveBeenCalled();
	});

	it('connects the runner to the runners channel only', async () => {
		// Node's Response refuses status 101, which only the Workers runtime allows.
		const hub = vi.fn(async () => ({ status: 200, webSocket: {} }));
		const { res } = await connect({ authorization, upgrade: 'websocket' }, hub);
		expect(res.status).toBe(200);
		expect(hub).toHaveBeenCalledExactlyOnceWith(
			'https://hub/connect?channel=runners',
			expect.anything()
		);
	});

	it('answers 503 when the Hub is down', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const hub = vi.fn(() => Promise.reject(new Error('down')));
		expect((await connect({ authorization, upgrade: 'websocket' }, hub)).res.status).toBe(503);
	});
});
