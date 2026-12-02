/** @file src/routes/invite/[token]/invite.server.test.ts */
// The invite landing page runs the acceptInvitation op, here on a migrated SQLite D1 (#235).
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { migratedSqlite, sqliteD1 } from '$lib/server/db/__tests__/sqliteD1';
import { load } from './+page.server';

vi.mock('$lib/server/topBoardPath', () => ({
	getTopBoardPath: vi.fn(),
	userLocale: vi.fn(async () => 'en')
}));

import { getTopBoardPath } from '$lib/server/topBoardPath';

const mockedTopBoard = vi.mocked(getTopBoardPath);

let sqlite: DatabaseSync;

/** Run the load and capture the thrown SvelteKit redirect. */
async function runLoad(
	token: string,
	session: unknown
): Promise<{ status: number; location: string }> {
	const args = {
		params: { token },
		locals: { auth: vi.fn().mockResolvedValue(session) },
		platform: { env: { DB: sqliteD1(sqlite) } }
	};
	try {
		await load(args as unknown as Parameters<typeof load>[0]);
	} catch (e) {
		if (e && typeof e === 'object' && 'status' in e && 'location' in e) {
			return { status: e.status as number, location: e.location as string };
		}
		throw e;
	}
	throw new Error('Expected load() to redirect');
}

const invitedSession = { user: { id: 'user-123', email: 'invitee@example.com' } };

/** One invitation for invitee@example.com to the owner's Team Board, token `tok-1`. */
function invite(status = 'pending', expires = '2099-01-01T00:00:00.000Z') {
	sqlite
		.prepare(
			`INSERT INTO board_invitations (id, board_id, inviter_id, invitee_email, role, status, token, expires_at)
			VALUES ('inv-1', 'board-1', 'owner-1', 'invitee@example.com', 'editor', ?, 'tok-1', ?)`
		)
		.run(status, expires);
}

const membership = () =>
	sqlite
		.prepare(`SELECT role FROM board_members WHERE board_id = 'board-1' AND user_id = 'user-123'`)
		.get() as { role: string } | undefined;

describe('invite/[token] load', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mockedTopBoard.mockResolvedValue(null);
		sqlite = migratedSqlite();
		sqlite.exec(`
			INSERT INTO users (id, username, email) VALUES
				('owner-1', 'owner', 'owner@example.com'),
				('user-123', 'invitee', 'invitee@example.com');
			INSERT INTO boards (id, user_id, name, alias) VALUES ('board-1', 'owner-1', 'Team Board', 'team-board');
			INSERT INTO board_members (id, board_id, user_id, role) VALUES ('m0', 'board-1', 'owner-1', 'owner');`);
	});

	it('redirects an anonymous visitor to sign-in, preserving the token', async () => {
		const result = await runLoad('tok 1', null);
		expect(result).toEqual({ status: 302, location: '/signin?invite=tok%201' });
	});

	it('accepts a matching pending invitation and redirects to the board', async () => {
		invite();
		const result = await runLoad('tok-1', invitedSession);

		expect(result.location).toBe('/en/owner/team-board');
		expect(membership()).toEqual({ role: 'editor' });
	});

	it('does not re-accept an already accepted invitation', async () => {
		invite('accepted');
		const result = await runLoad('tok-1', invitedSession);

		expect(result.location).toBe('/en/owner/team-board');
		expect(membership()).toBeUndefined();
	});

	it('falls back to the top board when no invitation matches the account', async () => {
		mockedTopBoard.mockResolvedValue('/en/owner/other-board');
		const result = await runLoad('tok-1', invitedSession);

		expect(result.location).toBe('/en/owner/other-board');
		expect(membership()).toBeUndefined();
	});

	it('does not accept an expired invitation', async () => {
		invite('pending', '2020-01-01T00:00:00.000Z');
		const result = await runLoad('tok-1', invitedSession);

		expect(result.location).toBe('/en');
		expect(membership()).toBeUndefined();
	});

	it('falls back to the locale root when nothing else resolves', async () => {
		const result = await runLoad('tok-1', invitedSession);
		expect(result.location).toBe('/en');
	});
});
