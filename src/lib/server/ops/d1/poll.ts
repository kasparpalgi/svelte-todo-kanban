/** @file src/lib/server/ops/d1/poll.ts */
// The 30 s poll on D1: one statement, the same `board` stamp parts as the Hasura op.
import { sql } from 'drizzle-orm';
import { boardRole, canRead } from '$lib/server/access';
import type { D1Run } from './types';

const unread = (userId: string) =>
	sql`(select count(*) from notifications where user_id = ${userId} and is_read = 0)`;

export const poll: D1Run<'poll'> = async (ctx, { boardId }) => {
	const { d1, userId } = ctx;
	if (!boardId || !canRead(await boardRole(ctx, boardId))) {
		const row = await d1.get<{ unread: number }>(sql`select ${unread(userId)} as unread`);
		return { board: null, unread: row?.unread ?? 0 };
	}
	// Every card, list, label and comment write stamps `boards.changed_at` in its batch —
	// the runner's too — so the stamp alone fingerprints the board: a few rows read a poll,
	// where counting the board's cards read ~400 (D1 Free read limit, 2026-12-03).
	const row = await d1.get<{
		unread: number;
		changed_at: string | null;
		updated_at: string | null;
	}>(sql`select ${unread(userId)} as unread, b.changed_at, b.updated_at
		from boards b where b.id = ${boardId}`);
	const board = [row?.changed_at, row?.updated_at].join('|');
	return { board, unread: row?.unread ?? 0 };
};
