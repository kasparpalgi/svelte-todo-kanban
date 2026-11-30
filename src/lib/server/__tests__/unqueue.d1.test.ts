/** @file src/lib/server/__tests__/unqueue.d1.test.ts */
// A card leaving the agent list on D1 (#258): the task file path and the card comment
// are written to D1, the comment through the createComment op. A runner's claim on an Auto
// card goes with the file (klarity-claude-kit#23); a machine the person picked stays.
import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/graphql/server-client', () => ({
	serverRequest: () => {
		throw new Error('Hasura called on D1');
	}
}));
let fileText = '> Run with: Sonnet 5 / medium\n\n# T\n';
vi.mock('$lib/server/github', () => ({
	getGithubToken: async () => 'token',
	githubRequest: async () => ({ sha: 'abc', content: btoa(fileText) })
}));
vi.mock('$lib/server/taskdir', () => ({ commitTree: async () => {} }));

import { d1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { ensureMachine, type TaskCard } from '$lib/server/taskfile';
import { unqueue } from '../unqueue';

const T1 = 'd0000000-0000-4000-8000-000000000001';

function board(machine: string | null) {
	const sqlite = migratedSqlite();
	sqlite.exec(`
			INSERT INTO users (id, username) VALUES ('me', 'me');
			INSERT INTO boards (id, user_id, name, alias) VALUES ('b1', 'me', 'B', 'b');
			INSERT INTO board_members (id, board_id, user_id, role) VALUES ('m1', 'b1', 'me', 'owner');
			INSERT INTO lists (id, board_id, name, sort_order) VALUES ('l1', 'b1', 'L', 1);
			INSERT INTO todos (id, user_id, list_id, title, alias, task_file_path, github_issue_number)
				VALUES ('${T1}', 'me', 'l1', 'T', 't', '.claude/todo/7-x-TODO.md', 7);`);
	sqlite.prepare(`UPDATE todos SET agent_machine = ?`).run(machine);
	const ctx = { userId: 'me', db: async () => ({}) as never, d1: d1(sqliteD1(sqlite)) };
	const todo = {
		id: T1,
		task_file_path: '.claude/todo/7-x-TODO.md',
		github_issue_number: 7,
		agent_machine: machine
	};
	const row = <T = Record<string, unknown>>(q: string) => sqlite.prepare(q).get() as T;
	return { ctx, todo, row };
}

describe('unqueue on D1', () => {
	it('points the card at the draft and says so in a comment', async () => {
		const { ctx, todo, row } = board(null);

		const res = await unqueue(ctx, todo, { owner: 'o', repo: 'r' });

		expect(await res.json()).toEqual({ success: true, path: '.claude/todo/7-x.md' });
		expect(row(`SELECT task_file_path FROM todos`).task_file_path).toBe('.claude/todo/7-x.md');
		expect(row(`SELECT content FROM comments`).content).toBe(
			'Task file back to draft: .claude/todo/7-x.md (#7)'
		);
	});

	it("clears a runner's claim, so Backlog and back queues the task for any runner", async () => {
		fileText = '> Run with: Sonnet 5 / medium\n\n# T\n';
		const { ctx, todo, row } = board('dell');

		await unqueue(ctx, todo, { owner: 'o', repo: 'r' });

		const card = row<TaskCard>(`SELECT id, title, agent_machine FROM todos`);
		expect(card.agent_machine).toBeNull();
		expect(ensureMachine(fileText, card)).not.toMatch(/> Machine:/);
	});

	it('keeps a machine the person picked', async () => {
		fileText = '> Run with: Sonnet 5 / medium\n> Machine: dell\n\n# T\n';
		const { ctx, todo, row } = board('dell');

		await unqueue(ctx, todo, { owner: 'o', repo: 'r' });

		const card = row<TaskCard>(`SELECT id, title, agent_machine FROM todos`);
		expect(card.agent_machine).toBe('dell');
		expect(ensureMachine(fileText, card)).toMatch(/^> Machine: dell$/m);
	});
});
