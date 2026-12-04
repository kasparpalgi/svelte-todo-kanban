/** @file src/lib/server/ops/invitations.ts */
// Board invitations. A board owner sends and cancels them; the invitee (matched by
// email or username) accepts or declines. Accepting is one op for the bell and for
// /invite/<token>: it checks the invitation, then joins with the invited role (#228).
import { z } from 'zod';

import { defineOp } from './op';

const which = z.union([
	z.object({ id: z.guid() }),
	z.object({ token: z.string().min(1).max(255) })
]);

/** Pending invitations of a board, for its members' sharing panel. */
export const getBoardInvitations = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid() })
});

/** The caller's own pending, unexpired invitations, for the bell. */
export const getMyInvitations = defineOp({
	auth: 'user',
	input: z.object({})
});

export const createBoardInvitation = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid(),
		invitee: z.string().trim().min(1).max(255),
		role: z.enum(['editor', 'viewer'])
	})
});

export const cancelInvitation = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});

/** Joins the board with the invited role. Accepting twice is fine; returns the board either way. */
export const acceptInvitation = defineOp({
	auth: 'user',
	input: which
});

export const declineInvitation = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
