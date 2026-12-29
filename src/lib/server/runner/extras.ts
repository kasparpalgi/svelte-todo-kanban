/** @file src/lib/server/runner/extras.ts */
// The runner's comments, attachments and Claude bookkeeping (#231).
import { z } from 'zod';

import { defineOp } from '$lib/server/ops/op';

const id = z.guid();
const body = z.string().min(1).max(200_000);
const money = z.number().nonnegative();
const count = z.number().int().nonnegative();
const time = z.string().max(40);

/** A card's comments, newest first; narrowed to one author and/or one exact body. */
export const comments = defineOp({
	auth: 'public',
	input: z.object({ todoId: id, userId: id.optional(), content: body.optional() })
});

/** A Gitea issue comment's id (klarity-claude-kit#50): the runner links the two copies. */
const issueComment = z.number().int().positive();

export const createComment = defineOp({
	auth: 'public',
	input: z.object({
		todoId: id,
		userId: id,
		content: body,
		github_comment_id: issueComment.optional()
	})
});

export const updateComment = defineOp({
	auth: 'public',
	input: z
		.object({ id, content: body.optional(), github_comment_id: issueComment.optional() })
		.refine((i) => i.content !== undefined || i.github_comment_id !== undefined, 'nothing to set')
});

export const deleteComment = defineOp({
	auth: 'public',
	input: z.object({ id })
});

export const uploads = defineOp({
	auth: 'public',
	input: z.object({ todoId: id })
});

export const pricing = defineOp({
	auth: 'public',
	input: z.object({})
});

const priceRow = z.object({
	model: z.string().min(1).max(200),
	input_per_mtok: money,
	output_per_mtok: money,
	cache_write_per_mtok: money,
	cache_read_per_mtok: money,
	currency: z.string().max(10).optional(),
	source: z.string().max(500).optional()
});

/** Upsert prices keyed on `model`. */
export const upsertPricing = defineOp({
	auth: 'public',
	input: z.object({ rows: z.array(priceRow).max(500) })
});

/** One `claude_usage` row per session; re-sending the same session refreshes it. */
export const recordUsage = defineOp({
	auth: 'public',
	input: z.object({
		row: z.object({
			session_id: z.string().min(1).max(200),
			todo_id: id.nullable(),
			user_id: id,
			repo: z.string().max(200),
			model: z.string().max(200),
			input_tokens: count,
			output_tokens: count,
			cache_read_tokens: count,
			cache_write_tokens: count,
			usage_by_model: z.record(z.string(), z.unknown()),
			cost_usd: money,
			started_at: time.nullable(),
			ended_at: time.nullable()
		})
	})
});

/** The sessions started since a moment, with their card's effort: `npm run tiers`. */
export const usage = defineOp({
	auth: 'public',
	input: z.object({ since: time })
});

/** Writes the task files that never got written: the Worker's hourly cron (#292). */
export const requeueStuck = defineOp({
	auth: 'public',
	input: z.object({})
});
