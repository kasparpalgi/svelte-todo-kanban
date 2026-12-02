/** @file src/routes/api/data/__tests__/data.test.ts */
// The endpoint on D1 (#235). By default the binding throws, so a check that should answer
// before the database turns into a 500 if it reaches it.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';

const { POST } = await import('../[op]/+server');

const USER = '11111111-1111-4111-8111-111111111111';
const BOARD = '22222222-2222-4222-8222-222222222222';

const broken = {
	prepare: () => {
		throw new Error('connection refused at 10.0.0.1');
	}
};

let db: object = broken;

async function post(op: string, body: unknown, userId: string | null = USER) {
	const request = new Request(`http://x/api/data/${op}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const locals = { auth: async () => (userId ? { user: { id: userId } } : null) };
	const platform = { env: { DB: db } };
	const response = await POST({ params: { op }, request, locals, platform } as never);
	return { status: response.status, body: await response.json() };
}

describe('POST /api/data/[op]', () => {
	beforeEach(() => {
		db = broken;
	});

	it('answers 404 for an unknown op, including inherited object keys', async () => {
		expect((await post('dropTables', {})).status).toBe(404);
		expect((await post('constructor', {})).status).toBe(404);
	});

	it('answers 401 without a session', async () => {
		const { status, body } = await post('getLogs', {}, null);
		expect(status).toBe(401);
		expect(body.error).toBe('Authentication required');
	});

	it('answers 400 for input that fails the schema, or a body that is not JSON', async () => {
		const bad = await post('getLogs', { limit: 5000 });
		expect(bad.status).toBe(400);
		expect(bad.body.error).toContain('limit');
		expect((await post('getLogs', 'not json')).status).toBe(400);
		expect((await post('poll', { boardId: 'nope' })).status).toBe(400);
	});

	it('runs the op as the session user and returns { data }', async () => {
		const sqlite = migratedSqlite();
		db = sqliteD1(sqlite);
		sqlite.exec(`
			INSERT INTO users (id, username) VALUES ('${USER}', 'me'), ('other', 'other');
			INSERT INTO logs (id, level, component, message, user_id) VALUES
				('l1', 'info', 'c', 'mine', '${USER}'), ('l2', 'info', 'c', 'theirs', 'other');`);

		const { status, body } = await post('getLogs', {});

		expect(status).toBe(200);
		expect(body.data.logs.map((l: { message: string }) => l.message)).toEqual(['mine']);
		expect(body.data.logs_aggregate).toEqual({ aggregate: { count: 1 } });
	});

	it('answers 500 with a generic message when the database fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});

		const { status, body } = await post('poll', { boardId: BOARD });

		expect(status).toBe(500);
		expect(body).toEqual({ error: 'poll failed' });
	});
});
