/** @file src/lib/server/ops/activity.ts */
// The board's activity feed, for its members. Rows are written by the card ops
// themselves (cardAccess.ts `written`), never sent by the browser (#229).
import { z } from 'zod';

import { defineOp } from './op';

export const getBoardActivity = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid(),
		limit: z.number().int().min(1).max(200).default(100),
		offset: z.number().int().min(0).default(0)
	})
});
