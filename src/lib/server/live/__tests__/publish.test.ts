/** @file src/lib/server/live/__tests__/publish.test.ts */
// Writes publish the boards and bells they touched, after the batch (#278).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { d1, type D1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { ops, type OpName } from '$lib/server/ops';
import { runOp } from '$lib/server/ops/run';
import { runnerD1 } from '$lib/server/runner/d1';
import { livePublisher } from '../publish';

// Not `vite dev`, whose Hub binding cannot run the class.
vi.mock('$app/environment', () => ({ browser: false, dev: false, building: false, version: '1' }));

const B = 'b0000000-0000-4000-8000-000000000001';
const B2 = 'b0000000-0000-4000-8000-000000000002';
const L = 'c0000000-0000-4000-8000-000000000001';
const L2 = 'c0000000-0000-4000-8000-000000000002';
const T = 'd0000000-0000-4000-8000-000000000001';
const ME = 'a0000000-0000-4000-8000-000000000001';
const ANN = 'a0000000-0000-4000-8000-000000000002';

let sqlite: DatabaseSync;
let db: D1;
const live = vi.fn();

beforeEach(() => {
	live.mockReset();
	sqlite = migratedSqlite();
	db = d1(sqliteD1(sqlite));
	sqlite.exec(`
		INSERT INTO users (id, username) VALUES ('${ME}', 'me'), ('${ANN}', 'ann');
		INSERT INTO boards (id, user_id, name, alias) VALUES
			('${B}', '${ME}', 'One', 'one'), ('${B2}', '${ME}', 'Two', 'two');
		INSERT INTO board_members (id, board_id, user_id, role) VALUES ('m1', '${B}', '${ANN}', 'editor');
		INSERT INTO lists (id, board_id, name, sort_order) VALUES
			('${L}', '${B}', 'Todo', 1), ('${L2}', '${B2}', 'Todo', 1);
		INSERT INTO todos (id, user_id, list_id, title, alias) VALUES ('${T}', '${ME}', '${L}', 'One', 'one');
		INSERT INTO todo_assignees (todo_id, user_id) VALUES ('${T}', '${ANN}');`);
});

const ctx = (userId: string | null = ME) => ({
	userId,
	db: async () => ({}) as never,
	d1: db,
	live
});
const op = (name: OpName, input: unknown) => runOp(name, ctx(), ops[name].input.parse(input));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const runner = (name: keyof typeof runnerD1, input: any) =>
	(runnerD1[name] as any)(ctx(null), input);

describe('app writes publish', () => {
	it('written: the stamped board and the notified users, never the author', async () => {
		await op('createComment', { todoId: T, content: 'Hi' });
		expect(live).toHaveBeenCalledExactlyOnceWith([`board:${B}`, `user:${ANN}`]);
	});

	it('a list write publishes its board, a move both boards', async () => {
		await op('createList', { boardId: B, name: 'Done' });
		expect(live).toHaveBeenLastCalledWith([`board:${B}`]);
		await op('updateList', { id: L, set: { board_id: B2 } });
		expect(live).toHaveBeenLastCalledWith([`board:${B}`, `board:${B2}`]);
	});

	it('a refused write publishes nothing', async () => {
		const stranger = ctx(ANN.replace('2', '9'));
		await expect(runOp('updateList', stranger, { id: L, set: { name: 'x' } })).rejects.toThrow();
		expect(live).not.toHaveBeenCalled();
	});
});

describe('runner writes publish the board stampCard returned (no extra read)', () => {
	it('createCard, updateCard, a move and deleteCard', async () => {
		await runner('createCard', { title: 'New', list_id: L2, user_id: ME });
		expect(live).toHaveBeenLastCalledWith([`board:${B2}`]);
		await runner('updateCard', { id: T, set: { title: 'Renamed' } });
		expect(live).toHaveBeenLastCalledWith([`board:${B}`]);
		await runner('updateCard', { id: T, set: { list_id: L2 } });
		expect(live).toHaveBeenLastCalledWith([`board:${B}`, `board:${B2}`]);
		await runner('createComment', { todoId: T, userId: ME, content: 'Results' });
		expect(live).toHaveBeenLastCalledWith([`board:${B2}`]);
		await runner('deleteCard', { id: T });
		expect(live).toHaveBeenLastCalledWith([`board:${B2}`]);
	});

	it('a missing card publishes to no board', async () => {
		await runner('deleteCard', { id: 'nope' });
		expect(live).toHaveBeenLastCalledWith([]);
	});
});

describe('livePublisher', () => {
	const platform = (fetch: () => Promise<Response>) => {
		const waitUntil = vi.fn();
		const stub = { fetch: vi.fn(fetch) };
		const HUB = { idFromName: vi.fn(() => 'id'), get: vi.fn(() => stub) };
		return { waitUntil, stub, platform: { env: { HUB }, ctx: { waitUntil } } as never };
	};

	it('is off without the HUB binding', () => {
		expect(livePublisher(undefined)).toBeUndefined();
		expect(livePublisher({ env: {}, ctx: {} } as never)).toBeUndefined();
	});

	it('POSTs the unique channels once, inside waitUntil', async () => {
		const p = platform(async () => new Response('2'));
		livePublisher(p.platform)!(['board:1', 'board:1', 'user:2']);
		expect(p.stub.fetch).toHaveBeenCalledExactlyOnceWith('https://hub/publish', {
			method: 'POST',
			body: '["board:1","user:2"]'
		});
		await p.waitUntil.mock.calls[0][0];
	});

	it('never throws or rejects when the Hub fails; skips an empty list', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const p = platform(() => Promise.reject(new Error('down')));
		const publish = livePublisher(p.platform)!;
		publish([]);
		expect(p.stub.fetch).not.toHaveBeenCalled();
		publish(['board:1']);
		await expect(p.waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});
});
