/** @file src/lib/server/ops/todos.ts */
// Cards: the board's rows, one card's full body, content search, and create / update /
// delete. Anyone who can see the board reads its cards; owners and editors change them,
// viewers are read-only (#229). The server writes the activity row, not the browser.
import { z } from 'zod';

import { defineOp } from './op';

const title = z.string().trim().min(1).max(1000);
const content = z.string().max(1_000_000).nullable();
const hours = z.number().min(0).max(100_000).nullable();
const when = z.string().max(40).nullable();

/** `%` and `_` in a search term are text, not LIKE wildcards. */
export const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

/** A page of a board's open or completed cards, without bodies (#211). */
export const getTodos = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid().optional(),
		completed: z.boolean().default(false),
		limit: z.number().int().min(1).max(1000).default(100),
		offset: z.number().int().min(0).default(0)
	})
});

/** One card with its full body, or null when it is gone. */
export const getTodo = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});

/** Ids of the board's cards whose body contains `term` ("search in content"). */
export const searchTodos = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid(), term: z.string().trim().min(1).max(200) })
});

/** A new card, assigned to its creator. */
export const createTodo = defineOp({
	auth: 'user',
	input: z.object({
		listId: z.guid(),
		title,
		content: content.optional(),
		sort_order: z.number().int(),
		priority: z.enum(['low', 'medium', 'high']).nullable().optional()
	})
});

export const updateTodo = defineOp({
	auth: 'user',
	input: z.object({
		id: z.guid(),
		set: z
			.object({
				title,
				content,
				completed_at: when,
				due_on: when,
				has_time: z.boolean(),
				sort_order: z.number().int(),
				priority: z.enum(['low', 'medium', 'high']).nullable(),
				min_hours: hours,
				max_hours: hours,
				actual_hours: hours,
				comment_hours: z.string().max(200).nullable(),
				agent_model: z.string().max(40).nullable(),
				agent_effort: z.string().max(40).nullable(),
				agent_machine: z.string().max(100).nullable(),
				agent_plan_first: z.boolean(),
				agent_sessions: z.enum(['multi', 'possible']).nullable(),
				list_id: z.guid(),
				assigned_to: z.guid().nullable()
			})
			.partial()
			.strict()
	})
});

export const deleteTodo = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
