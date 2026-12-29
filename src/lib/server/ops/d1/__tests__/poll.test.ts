/** @file src/lib/server/ops/d1/__tests__/poll.test.ts */
// poll on a real migrated SQLite (#233). The log ops went with #279 (Sentry).
import { beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { d1, type D1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { ops, type OpName } from '../../index';
import type { UserCtx } from '../../op';
import { runOp } from '../../run';

const B = '11111111-1111-4111-8111-111111111111';
let sqlite: DatabaseSync;
let db: D1;

beforeEach(() => {
	sqlite = migratedSqlite();
	db = d1(sqliteD1(sqlite));
	sqlite.exec(`
		INSERT INTO users (id, username) VALUES ('me', 'me'), ('ann', 'ann');
		INSERT INTO boards (id, user_id, name, alias, changed_at, updated_at)
			VALUES ('${B}', 'me', 'B', 'b', '2026-11-13T10:00:00.000Z', '2026-11-12T10:00:00.000Z');
		INSERT INTO lists (id, board_id, name, sort_order) VALUES ('l1', '${B}', 'To do', 1);
		INSERT INTO todos (id, user_id, list_id, title, alias, updated_at) VALUES
			('t1', 'me', 'l1', 'One', 'one', '2026-11-13T09:00:00.000Z'),
			('t2', 'me', 'l1', 'Two', 'two', '2026-11-13T11:00:00.000Z');
		INSERT INTO notifications (id, user_id, todo_id, type, is_read) VALUES
			('n1', 'me', 't1', 'assigned', 0), ('n2', 'me', 't2', 'assigned', 1),
			('n3', 'ann', 't1', 'assigned', 0);`);
});

const run = (name: OpName, input: unknown, userId = 'me') =>
	runOp(name, { userId, d1: db }, ops[name].input.parse(input));

describe('poll', () => {
	it('fingerprints the board by its changed_at and updated_at stamps', async () => {
		expect(await run('poll', { boardId: B })).toEqual({
			board: '2026-11-13T10:00:00.000Z|2026-11-12T10:00:00.000Z',
			unread: 1
		});
	});

	it("a card write tells its board's fingerprint before and after (#291)", async () => {
		const fingerprint = async () =>
			((await run('poll', { boardId: B })) as { board: string }).board;
		const from = await fingerprint();
		const ctx: UserCtx = { userId: 'me', d1: db };
		const T = '22222222-2222-4222-8222-222222222222';
		sqlite.exec(`INSERT INTO todos (id, user_id, list_id, title, alias)
			VALUES ('${T}', 'me', 'l1', 'Three', 'three')`);
		await runOp('updateTodo', ctx, { id: T, set: { title: 'New' } });
		expect(ctx.stamped).toEqual({ [B]: { from, to: await fingerprint() } });
	});

	it('gives only the unread count without a readable board', async () => {
		expect(await run('poll', {})).toEqual({ board: null, unread: 1 });
		expect(await run('poll', { boardId: B }, 'ann')).toEqual({ board: null, unread: 1 });
	});
});
