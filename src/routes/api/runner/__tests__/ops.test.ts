/** @file src/routes/api/runner/__tests__/ops.test.ts */
// What the endpoint itself checks before and after an op runs. The ops on D1: d1.test.ts.
import { describe, it, expect, vi } from 'vitest';

const TOKEN = 'r'.repeat(40);
vi.mock('$env/dynamic/private', () => ({ env: { RUNNER_API_TOKEN: TOKEN } }));

const { POST } = await import('../[op]/+server');

const CARD = '33333333-3333-4333-8333-333333333333';

/** A D1 binding that fails every statement, so a test that reaches the database shows it. */
const broken = {
	prepare: () => {
		throw new Error('secret detail');
	}
};

async function post(op: string, body: unknown, token = TOKEN) {
	const request = new Request(`http://x/api/runner/${op}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
		body: JSON.stringify(body)
	});
	const platform = { env: { DB: broken } };
	const response = await POST({ params: { op }, request, platform } as never);
	return { status: response.status, body: await response.json() };
}

describe('POST /api/runner/[op]', () => {
	it('answers 401 without the runner token, before anything else', async () => {
		expect((await post('board', { repo: 'x' }, 'wrong')).status).toBe(401);
		expect((await post('nope', {}, '')).status).toBe(401);
	});

	it('answers 404 for an unknown op and 400 for bad input', async () => {
		expect((await post('constructor', {})).status).toBe(404);
		expect((await post('claimCard', { id: 'x' })).status).toBe(400);
		expect((await post('updateCard', { id: CARD, set: { title: 'x' } })).status).toBe(400);
		expect((await post('cards', { ids: [CARD], paths: ['a'] })).status).toBe(400);
	});

	it('hides a database error behind a 500', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { status, body } = await post('boards', {});
		expect(status).toBe(500);
		expect(body.error).toBe('boards failed');
	});
});
