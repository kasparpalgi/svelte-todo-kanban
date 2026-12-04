/** @file src/lib/server/ops/notes.ts */
// A board's notes and their images. Anyone who can see the board reads them; owners and
// editors change them (viewers are read-only, #226 Decisions 5).
import { z } from 'zod';

import { defineOp } from './op';

const title = z.string().max(500);
const content = z.string().max(1_000_000).nullable();
const setInput = z
	.object({
		title,
		content,
		cover_image_url: z.string().max(2_000).nullable(),
		parent_id: z.guid().nullable(),
		sort_order: z.number().int()
	})
	.partial()
	.strict();

export const getNotes = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid() })
});

export const createNote = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid(),
		parentId: z.guid().nullable().default(null),
		title,
		content: content.default(null),
		// The Chrome extension saves a page with its preview image (#231).
		cover_image_url: z.string().max(2_000).nullable().default(null),
		sort_order: z.number().int().default(0)
	})
});

export const updateNote = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid(), set: setInput })
});

/** Sets sort_order 0..n-1 in the given order: the notes must share one board. */
export const reorderNotes = defineOp({
	auth: 'user',
	input: z.object({ ids: z.array(z.guid()).min(1).max(1000) })
});

export const deleteNote = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});

export const createNoteUpload = defineOp({
	auth: 'user',
	input: z.object({ noteId: z.guid(), url: z.string().min(1).max(2_000) })
});

export const deleteNoteUpload = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
