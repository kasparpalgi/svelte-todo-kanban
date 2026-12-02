/** @file src/routes/api/runner/__tests__/upload.test.ts */
// The checks before anything is stored. Storing and attaching on D1: d1.test.ts.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const storeFile = vi.fn();

const TOKEN = 'r'.repeat(32);
vi.mock('$env/dynamic/private', () => ({ env: { RUNNER_API_TOKEN: TOKEN } }));
vi.mock('$lib/server/storeFile', () => ({
	getR2Credentials: () => null,
	storeFile: (...a: unknown[]) => storeFile(...a)
}));

const { POST } = await import('../upload/+server');

const call = (headers: Record<string, string>, file: File) => {
	const form = new FormData();
	form.set('todo_id', 'card-1');
	form.set('file', file);
	const request = new Request('http://x/api/runner/upload', {
		method: 'POST',
		headers,
		body: form
	});
	return POST({ request } as never);
};

const bearer = { authorization: `Bearer ${TOKEN}` };
const png = new File([new Uint8Array([137, 80, 78, 71])], '069-a-1.png', { type: 'image/png' });

describe('POST /api/runner/upload', () => {
	beforeEach(() => {
		storeFile.mockReset();
	});

	it('refuses a caller without the runner token', async () => {
		expect((await call({ authorization: 'Bearer wrong' }, png)).status).toBe(401);
		// The Hasura admin secret no longer opens it (#231).
		expect((await call({ 'x-hasura-admin-secret': TOKEN }, png)).status).toBe(401);
		expect(storeFile).not.toHaveBeenCalled();
	});

	it('takes only PNGs', async () => {
		const txt = new File(['x'], 'a.txt', { type: 'text/plain' });
		expect((await call(bearer, txt)).status).toBe(400);
	});
});
