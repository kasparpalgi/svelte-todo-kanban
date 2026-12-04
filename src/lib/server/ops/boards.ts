/** @file src/lib/server/ops/boards.ts */
// Boards: the switcher list, one board by alias, and create / update / delete.
// Viewers are read-only; only an owner deletes a board (#228).
import { z } from 'zod';

import { defineOp } from './op';

const name = z.string().trim().min(1).max(200);

/** The switcher's boards (or the archived ones), in the order the switcher shows them. */
export const getBoards = defineOp({
	auth: 'user',
	input: z.object({ archived: z.boolean().default(false) })
});

/** One board by its URL alias, or null when the caller may not see it. */
export const getBoard = defineOp({
	auth: 'user',
	input: z.object({ alias: z.string().min(1).max(200) })
});

export const createBoard = defineOp({
	auth: 'user',
	input: z.object({ name, sort_order: z.number().int().default(0) })
});

export const updateBoard = defineOp({
	auth: 'user',
	input: z.object({
		id: z.guid(),
		set: z
			.object({
				name,
				sort_order: z.number().int(),
				github: z.string().max(10_000).nullable(),
				is_public: z.boolean(),
				allow_public_comments: z.boolean(),
				settings: z.record(z.string(), z.unknown()),
				archived_at: z.iso.datetime({ offset: true }).nullable(),
				client_id: z.guid().nullable()
			})
			.partial()
			.strict()
	})
});

export const deleteBoard = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
