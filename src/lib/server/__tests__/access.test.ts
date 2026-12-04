/** @file src/lib/server/__tests__/access.test.ts */
import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { d1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { boardRole, canEdit, canRead } from '../access';
import type { Ctx } from '../ops/op';

const ME = 'me';

let sqlite: DatabaseSync;
const ctxFor = (userId: string | null = ME): Ctx => ({ userId, d1: d1(sqliteD1(sqlite)) });

beforeEach(() => {
	sqlite = migratedSqlite();
	sqlite.exec(`
		INSERT INTO users (id, username, email) VALUES ('me', 'me', 'me@example.com'), ('other', 'other', NULL);
		INSERT INTO boards (id, user_id, name, alias, is_public) VALUES
			('mine', 'me', 'Mine', 'mine', 0), ('mine-public', 'me', 'Mine public', 'mine-public', 1),
			('owner-member', 'other', 'A', 'a', 0), ('editor', 'other', 'B', 'b', 0),
			('viewer', 'other', 'C', 'c', 0), ('public', 'other', 'D', 'd', 1),
			('public-editor', 'other', 'E', 'e', 1), ('private', 'other', 'F', 'f', 0);
		INSERT INTO board_members (id, board_id, user_id, role) VALUES
			('m1', 'owner-member', 'me', 'owner'), ('m2', 'editor', 'me', 'editor'),
			('m3', 'viewer', 'me', 'viewer'), ('m4', 'public-editor', 'me', 'editor');`);
});

describe('boardRole', () => {
	it.each([
		['the owner', 'mine', 'owner'],
		['an owner member', 'owner-member', 'owner'],
		['an editor', 'editor', 'editor'],
		['a viewer', 'viewer', 'viewer'],
		['anyone, on a public board', 'public', 'public'],
		['a member of a public board, by their role', 'public-editor', 'editor'],
		['a stranger, on a private board', 'private', null],
		['anyone, for a board that does not exist', 'nope', null]
	])('%s', async (_, boardId, expected) => {
		expect(await boardRole(ctxFor(), boardId)).toBe(expected);
	});

	it('gives a signed-out caller a public board only', async () => {
		expect(await boardRole(ctxFor(null), 'mine-public')).toBe('public');
		expect(await boardRole(ctxFor(null), 'mine')).toBeNull();
	});

	it('looks a board up once per request', async () => {
		const ctx = ctxFor();
		const prepare = vi.spyOn(sqlite, 'prepare');
		await Promise.all([boardRole(ctx, 'mine'), boardRole(ctx, 'mine')]);
		await boardRole(ctx, 'editor');
		expect(prepare).toHaveBeenCalledTimes(2);

		// A new request is a new ctx: no stale role carried over.
		await boardRole({ ...ctx }, 'mine');
		expect(prepare).toHaveBeenCalledTimes(3);
	});
});

describe('canRead / canEdit', () => {
	it('lets every role read and only owners and editors edit', () => {
		expect(['owner', 'editor', 'viewer', 'public'].every((r) => canRead(r as never))).toBe(true);
		expect(canRead(null)).toBe(false);
		expect(canEdit('owner') && canEdit('editor')).toBe(true);
		expect(canEdit('viewer') || canEdit('public') || canEdit(null)).toBe(false);
	});
});
