/** @file src/lib/server/ops/members.ts */
// Board members. Anyone who can read the board sees them; only an owner changes a
// role or removes someone, and a member may leave (#228). Joining is acceptInvitation.
import { z } from 'zod';

import { defineOp } from './op';

export const getBoardMembers = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid() })
});

export const updateBoardMember = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid(), role: z.enum(['owner', 'editor', 'viewer']) })
});

export const removeBoardMember = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
