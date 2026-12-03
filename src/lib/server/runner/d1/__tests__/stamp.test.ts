/** @file src/lib/server/runner/d1/__tests__/stamp.test.ts */
// Runner writes stamp `boards.changed_at`: the 30 s poll compares only that stamp.
import { beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { d1, type D1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { runnerD1 } from '..';

const OLD = '2026-01-01T00:00:00.000Z';
let sqlite: DatabaseSync;
let db: D1;

beforeEach(() => {
	sqlite = migratedSqlite();
	db = d1(sqliteD1(sqlite));
	sqlite.exec(`
		INSERT INTO users (id, username) VALUES ('me', 'me');
		INSERT INTO boards (id, user_id, name, alias, changed_at) VALUES
			('b1', 'me', 'One', 'one', '${OLD}'), ('b2', 'me', 'Two', 'two', '${OLD}');
		INSERT INTO lists (id, board_id, name, sort_order) VALUES ('l1', 'b1', 'TODO', 1), ('l2', 'b2', 'TODO', 1);
		INSERT INTO todos (id, user_id, list_id, title, alias) VALUES ('t1', 'me', 'l1', 'One', 'one');`);
});

const ctx = () => ({ userId: 'runner', db: async () => ({}) as never, d1: db });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (name: keyof typeof runnerD1, input: any) => (runnerD1[name] as any)(ctx(), input);
const stamps = () =>
	Object.fromEntries(
		(
			sqlite.prepare('select id, changed_at from boards order by id').all() as {
				id: string;
				changed_at: string;
			}[]
		).map((r) => [r.id, r.changed_at !== OLD])
	);

describe('runner writes stamp the board', () => {
	it('createCard stamps its board only', async () => {
		await run('createCard', { title: 'New', list_id: 'l2', user_id: 'me' });
		expect(stamps()).toEqual({ b1: false, b2: true });
	});

	it('updateCard stamps the board; a move stamps both boards', async () => {
		expect(await run('updateCard', { id: 't1', set: { title: 'Renamed' } })).toEqual({
			updated: true
		});
		expect(stamps()).toEqual({ b1: true, b2: false });
		sqlite.exec(`UPDATE boards SET changed_at = '${OLD}'`);
		expect(await run('updateCard', { id: 't1', set: { list_id: 'l2' } })).toEqual({
			updated: true
		});
		expect(stamps()).toEqual({ b1: true, b2: true });
	});

	it('claim, release, comment and delete stamp the board', async () => {
		for (const [name, input, want] of [
			['claimCard', { id: 't1', machine: 'mate' }, { claimed: true }],
			['releaseCard', { id: 't1', machine: 'mate' }, { released: true }],
			['createComment', { todoId: 't1', userId: 'me', content: 'Results' }, undefined],
			['deleteCard', { id: 't1' }, { deleted: true }]
		] as const) {
			sqlite.exec(`UPDATE boards SET changed_at = '${OLD}'`);
			const out = await run(name, input);
			if (want) expect(out).toEqual(want);
			expect(stamps(), name).toEqual({ b1: true, b2: false });
		}
	});

	it('a missing card stamps nothing', async () => {
		expect(await run('deleteCard', { id: 'nope' })).toEqual({ deleted: false });
		expect(stamps()).toEqual({ b1: false, b2: false });
	});
});
