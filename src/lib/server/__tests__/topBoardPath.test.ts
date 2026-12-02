/** @file src/lib/server/__tests__/topBoardPath.test.ts */
// Where a signed-in user lands (task 153), on a migrated SQLite D1 (#235).
import { describe, it, expect } from 'vitest';
import { d1 } from '$lib/server/db';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import type { Ctx } from '$lib/server/ops/op';
import { getTopBoardPath } from '../topBoardPath';

type Board = { alias: string; owner: string; members?: string[]; invited?: string[] };

/** A ctx on a fresh database with these users (locale `en` unless given) and boards. */
function seed(boards: Board[], locale = 'en'): Ctx {
	const sqlite = migratedSqlite();
	const people = ['u1', 'alice', 'bob', 'carol', 'stranger'];
	for (const id of people) {
		sqlite
			.prepare(`INSERT INTO users (id, username, email, locale) VALUES (?, ?, ?, ?)`)
			.run(id, id, `${id}@example.com`, id === 'u1' ? locale : 'en');
	}
	for (const { alias, owner, members = [], invited = [] } of boards) {
		const id = `b-${alias}`;
		sqlite
			.prepare(`INSERT INTO boards (id, user_id, name, alias) VALUES (?, ?, ?, ?)`)
			.run(id, owner, alias, alias);
		for (const [user, role] of [[owner, 'owner'], ...members.map((m) => [m, 'editor'])]) {
			sqlite
				.prepare(`INSERT INTO board_members (id, board_id, user_id, role) VALUES (?, ?, ?, ?)`)
				.run(`${id}-${user}`, id, user, role);
		}
		for (const user of invited) {
			sqlite
				.prepare(
					`INSERT INTO board_invitations (id, board_id, inviter_id, invitee_email, role)
					VALUES (?, ?, ?, ?, 'editor')`
				)
				.run(`${id}-inv-${user}`, id, owner, `${user}@example.com`);
		}
	}
	return { userId: null, db: async () => ({}) as never, d1: d1(sqliteD1(sqlite)) };
}

describe('getTopBoardPath', () => {
	it('returns null without a user id', async () => {
		expect(await getTopBoardPath(seed([]), { user: {} })).toBeNull();
	});

	it('goes to the last visited board when the user can still see it', async () => {
		const ctx = seed([{ alias: 'my-board', owner: 'alice', members: ['u1'] }], 'et');
		const session = { user: { id: 'u1', settings: { lastBoardAlias: 'my-board' } } };
		expect(await getTopBoardPath(ctx, session)).toBe('/et/alice/my-board');
	});

	it("skips a last board the user can't see any more", async () => {
		const ctx = seed([
			{ alias: 'gone', owner: 'stranger' },
			{ alias: 'mine', owner: 'u1' }
		]);
		const session = { user: { id: 'u1', settings: { lastBoardAlias: 'gone' } } };
		expect(await getTopBoardPath(ctx, session)).toBe('/en/u1/mine');
	});

	it('prefers an own board over a member board, and skips boards only invited to', async () => {
		const ctx = seed([
			{ alias: 'invited', owner: 'carol', invited: ['u1'] },
			{ alias: 'team', owner: 'bob', members: ['u1'] },
			{ alias: 'own', owner: 'u1' }
		]);
		expect(await getTopBoardPath(ctx, { user: { id: 'u1' } })).toBe('/en/u1/own');
	});

	it('falls back to a member board', async () => {
		const ctx = seed([
			{ alias: 'invited', owner: 'carol', invited: ['u1'] },
			{ alias: 'team', owner: 'bob', members: ['u1'] }
		]);
		expect(await getTopBoardPath(ctx, { user: { id: 'u1' } })).toBe('/en/bob/team');
	});

	it('returns null when the user has no board', async () => {
		expect(await getTopBoardPath(seed([]), { user: { id: 'u1' } })).toBeNull();
	});
});
