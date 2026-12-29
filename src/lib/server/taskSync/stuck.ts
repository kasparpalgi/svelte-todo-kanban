/** @file src/lib/server/taskSync/stuck.ts */
// The backstop for a card in the agent list whose -TODO file was never written: `updateTodo`
// writes it in `waitUntil`, and a Worker stopped for its CPU limit there says nothing (#292).
// Once an hour (the cron in wrangler.jsonc) one query looks at every board. Until then each
// runner asked for each repo every 15 minutes, and in the logs we have never healed a card.
import { and, eq, gt, isNotNull, isNull, lte, notLike, or, sql } from 'drizzle-orm';
import { boards, lists, todos } from '$lib/server/db/schema';
import { serverLog } from '$lib/server/log';
import type { Ctx } from '$lib/server/ops/op';
import { writeTaskFile } from './write';

const MINUTE = 60_000;
/** Younger is maybe mid-write. */
const SETTLED = 10 * MINUTE;
/** As long as the cron's step, so each card is tried once: a second failure is a person's,
 * who finds the reason in the card's comments. */
const WINDOW = 60 * MINUTE;
/** A run has 10 ms of CPU. */
const MOST = 3;

export async function stuckCards(ctx: Ctx, now = Date.now()) {
	const at = (ms: number) => new Date(now - ms).toISOString();
	return ctx.d1
		.select({ id: todos.id, owner: boards.user_id })
		.from(boards)
		.innerJoin(
			lists,
			and(
				eq(lists.board_id, boards.id),
				eq(lists.id, sql`json_extract(${boards.settings}, '$.agent_list_id')`)
			)
		)
		.innerJoin(todos, eq(todos.list_id, lists.id))
		.where(
			and(
				isNotNull(boards.github_repo),
				isNull(boards.archived_at),
				isNull(todos.completed_at),
				gt(todos.updated_at, at(SETTLED + WINDOW)),
				lte(todos.updated_at, at(SETTLED)),
				// No file at all, or still the draft. A -DONE or -BLOCKED one has had its run.
				or(
					isNull(todos.task_file_path),
					and(
						notLike(todos.task_file_path, '%-TODO.md'),
						notLike(todos.task_file_path, '%-DONE.md'),
						notLike(todos.task_file_path, '%-BLOCKED.md')
					)
				)
			)
		)
		.limit(MOST);
}

/** Writes the missing files as each board's owner; how many it wrote. */
export async function requeueStuck(ctx: Ctx, now = Date.now()) {
	const cards = await stuckCards(ctx, now);
	let queued = 0;
	for (const { id, owner } of cards) {
		serverLog.warn('TaskFile', 'Card in the agent list without a task file, writing it', { id });
		const result = await writeTaskFile({ ...ctx, userId: owner }, id).catch((error) => {
			serverLog.error('TaskFile', 'Could not write a stuck card', { id, error });
			return null;
		});
		if (result && 'success' in result && result.success) queued++;
	}
	return { found: cards.length, queued };
}
