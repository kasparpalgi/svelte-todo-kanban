/** @file src/lib/server/taskSync/__tests__/stuck.test.ts */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';

const writeTaskFile = vi.fn();
vi.mock('../write', () => ({ writeTaskFile: (...a: unknown[]) => writeTaskFile(...a) }));

import { d1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { requeueStuck, stuckCards } from '../stuck';

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
let sqlite: DatabaseSync;
const ctx = () => ({ userId: null, d1: d1(sqliteD1(sqlite)) });

/** A card in `list`, last changed `minutes` ago. */
const card = (id: string, minutes: number, path: string | null = null, list = 'agent') =>
	sqlite
		.prepare(
			'INSERT INTO todos (id, user_id, list_id, title, alias, task_file_path, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
		)
		.run(id, 'me', list, id, id, path, ago(minutes));

beforeEach(() => {
	writeTaskFile.mockReset().mockResolvedValue({ success: true, path: 'x' });
	sqlite = migratedSqlite();
	sqlite.exec(`
		INSERT INTO users (id, username) VALUES ('me', 'me'), ('ann', 'ann');
		INSERT INTO boards (id, user_id, name, alias, github_repo, settings) VALUES
			('b1', 'ann', 'One', 'one', 'o/r', '{"agent_list_id":"agent"}'),
			('b2', 'me', 'No repo', 'two', NULL, '{"agent_list_id":"norepo"}');
		INSERT INTO lists (id, board_id, name, sort_order) VALUES
			('agent', 'b1', 'TODO', 1), ('backlog', 'b1', 'Backlog', 2), ('norepo', 'b2', 'TODO', 1);`);
});

describe('stuck cards', () => {
	it('finds agent-list cards with no file or only a draft, once settled', async () => {
		card('none', 20);
		card('draft', 60, 'doc/todo/1-a.md');
		card('queued', 20, 'doc/todo/2-b-TODO.md');
		card('done', 20, 'doc/todo/3-c-DONE.md');
		card('blocked', 20, 'doc/todo/4-d-BLOCKED.md');
		card('writing', 2);
		card('tried', 71);
		card('elsewhere', 20, null, 'backlog');
		card('unconnected', 20, null, 'norepo');
		expect((await stuckCards(ctx(), NOW)).map((c) => c.id).sort()).toEqual(['draft', 'none']);
	});

	it("writes each as its board's owner, and one failure does not stop the rest", async () => {
		card('a', 20);
		card('b', 20);
		writeTaskFile.mockRejectedValueOnce(new Error('GitHub is down'));
		expect(await requeueStuck(ctx(), NOW)).toEqual({ found: 2, queued: 1 });
		expect(writeTaskFile.mock.calls.map(([c]) => c.userId)).toEqual(['ann', 'ann']);
	});
});
