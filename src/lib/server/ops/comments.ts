/** @file src/lib/server/ops/comments.ts */
// A card's comments. Every board member reads and writes them, viewers included; only
// the author edits a comment, and the author or an owner/editor deletes it (#229). The
// server writes the activity row and notifies the card's assignees and subscribers.
import { z } from 'zod';

import { defineOp } from './op';

const content = z.string().trim().min(1).max(100_000);

export const preview = (text: string, max: number) =>
	text.length > max ? `${text.substring(0, max)}...` : text;

/** A page of a card's comments, newest first, and how many there are in all. */
export const getComments = defineOp({
	auth: 'user',
	input: z.object({
		todoId: z.guid(),
		limit: z.number().int().min(1).max(100).default(10),
		offset: z.number().int().min(0).default(0)
	})
});

export const createComment = defineOp({
	auth: 'user',
	input: z.object({ todoId: z.guid(), content })
});

export const updateComment = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid(), content })
});

export const deleteComment = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
