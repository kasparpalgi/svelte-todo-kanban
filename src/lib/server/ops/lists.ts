/** @file src/lib/server/ops/lists.ts */
// Board columns. Members read them, owners and editors change them (#228).
import { z } from 'zod';

import { defineOp } from './op';

const name = z.string().trim().min(1).max(200);

/** Lists of every board the caller owns or belongs to, plus `boardId` when they can read it (a public board). */
export const getLists = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid().optional() })
});

export const createList = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid(), name, sort_order: z.number().int().default(0) })
});

export const updateList = defineOp({
	auth: 'user',
	input: z.object({
		id: z.guid(),
		set: z.object({ name, sort_order: z.number().int(), board_id: z.guid() }).partial().strict()
	})
});

export const deleteList = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
