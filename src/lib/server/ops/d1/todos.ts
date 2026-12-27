/** @file src/lib/server/ops/d1/todos.ts */
// The card ops on D1, with the same access rules as ops/todos.ts. Create does what the
// set_todo_alias trigger did: an alias unique among that user's cards (#256).
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { canEdit, canRead, requireRole } from '$lib/server/access';
import { aliasBase, nextFree, prefixRange } from '$lib/server/db/rules';
import { board_members, boards, lists, todo_assignees, todos } from '$lib/server/db/schema';
import { serverLog } from '$lib/server/log';
import { rewriteTaskFile } from '$lib/server/taskSync/rewrite';
import { writeTaskFile } from '$lib/server/taskSync/write';
import { cardActivity } from '../cardActivity';
import { OpError } from '../op';
import {
	cardDetails,
	changed,
	requireCard,
	requireEditableList,
	written,
	type Ctx
} from './cardAccess';
import { boardCards, cardDetail, cardOrder, cardRows } from './cardRows';
import { contains, iso } from './sql';
import type { D1Run } from './types';

/** Cards of every board the caller owns or belongs to. */
const myCards = ({ d1, userId }: Ctx) =>
	inArray(
		todos.list_id,
		d1
			.select({ id: lists.id })
			.from(lists)
			.where(
				or(
					inArray(
						lists.board_id,
						d1.select({ id: boards.id }).from(boards).where(eq(boards.user_id, userId))
					),
					inArray(
						lists.board_id,
						d1
							.select({ id: board_members.board_id })
							.from(board_members)
							.where(eq(board_members.user_id, userId))
					)
				)
			)
	);

export const getTodos: D1Run<'getTodos'> = async (ctx, { boardId, completed, limit, offset }) => {
	if (boardId) {
		await requireRole(ctx, boardId, canRead);
		return boardCards(ctx.d1, { boardId, completed, limit, offset });
	}
	const done = completed ? isNotNull(todos.completed_at) : isNull(todos.completed_at);
	return cardRows(ctx.d1, and(done, myCards(ctx)), {
		orderBy: cardOrder(completed),
		limit,
		offset
	});
};

export const getTodo: D1Run<'getTodo'> = async (ctx, { id }) => {
	try {
		await requireCard(ctx, id, canRead);
	} catch (error) {
		if (error instanceof OpError && error.status === 404) return null;
		throw error;
	}
	return cardDetail(ctx.d1, id);
};

export const searchTodos: D1Run<'searchTodos'> = async (ctx, { boardId, term }) => {
	await requireRole(ctx, boardId, canRead);
	const rows = await ctx.d1
		.select({ id: todos.id })
		.from(todos)
		.innerJoin(lists, eq(lists.id, todos.list_id))
		.where(and(eq(lists.board_id, boardId), contains(todos.content, term)));
	return rows.map((r) => r.id);
};

/** A card alias this user has no card with yet (aliases are unique per user). */
async function cardAlias(ctx: Ctx, title: string) {
	const base = aliasBase(title, 'todo');
	const [from, to] = prefixRange(base);
	const taken = await ctx.d1
		.select({ alias: todos.alias })
		.from(todos)
		.where(
			and(
				eq(todos.user_id, ctx.userId),
				sql`${todos.alias} >= ${from}`,
				sql`${todos.alias} < ${to}`
			)
		);
	return nextFree(
		base,
		taken.map((r) => r.alias)
	);
}

/** A new card's agent tier: Opus 5.6 / medium, not Auto (klarity-claude-kit#39). */
const DEFAULT_AGENT = { agent_model: 'opus-5.6', agent_effort: 'medium' } as const;

/** A new card, assigned to its creator. Never on the agent list: an agent would start on a
 * half-written card, so it is moved there when ready (#285). */
export const createTodo: D1Run<'createTodo'> = async (ctx, input) => {
	const { listId, title, content, sort_order, priority } = input;
	const list = await requireEditableList(ctx, listId);
	if (list.isAgentList) {
		throw new OpError(400, 'Agents start on this list at once: add the card to another list');
	}
	const id = crypto.randomUUID();
	const card = {
		id,
		list_id: listId,
		title,
		content: content || null,
		sort_order,
		priority: priority ?? null,
		user_id: ctx.userId,
		alias: await cardAlias(ctx, title),
		...DEFAULT_AGENT
	};
	await written(
		ctx,
		[
			ctx.d1.insert(todos).values(card),
			ctx.d1.insert(todo_assignees).values({ todo_id: id, user_id: ctx.userId })
		],
		[list.board_id],
		{ logs: [{ todo_id: id, action_type: 'created' }] }
	);
	return cardDetails(ctx, id);
};

export const updateTodo: D1Run<'updateTodo'> = async (ctx, { id, set }) => {
	const { card, boardId } = await requireCard(ctx, id, canEdit);
	// Moving a card to another list needs edit rights on that list's board too.
	const target =
		set.list_id && set.list_id !== card.list_id
			? await requireEditableList(ctx, set.list_id)
			: null;

	const { assigned_to, completed_at, due_on, ...rest } = set;
	// No column on D1: the primary is the oldest assignee. No client sends it any more.
	if (assigned_to !== undefined) throw new OpError(400, 'Use assignUser / unassignUser');
	const values = {
		...rest,
		...(completed_at !== undefined && { completed_at: completed_at && iso(completed_at) }),
		...(due_on !== undefined && { due_on: due_on && iso(due_on) })
	};
	const write = ctx.d1.update(todos).set(values).where(eq(todos.id, id));
	const log = cardActivity(card, set, target?.name);
	await written(ctx, [write], [boardId, target?.board_id], {
		logs: log ? [{ ...log, todo_id: id }] : []
	});
	// The task file follows the card here, not from the browser: the tab may close at once.
	// A move writes or unqueues it; new text rewrites only a queued -TODO, as a commit per
	// draft save buried main.
	if (target) {
		ctx.defer?.(syncTaskFile(id, () => writeTaskFile(ctx, id)));
	} else if (
		set.content !== undefined &&
		set.content !== card.content &&
		/-TODO\.md$/i.test(card.task_file_path ?? '')
	) {
		ctx.defer?.(syncTaskFile(id, () => rewriteTaskFile(ctx, id)));
	}
	return cardDetails(ctx, id);
};

/** Nobody waits for deferred work, so what it throws is logged. */
const syncTaskFile = (todoId: string, run: () => Promise<unknown>) =>
	run().catch((error) => serverLog.error('TaskFile', 'Task file sync failed', { todoId, error }));

export const deleteTodo: D1Run<'deleteTodo'> = async (ctx, { id }) => {
	const { boardId } = await requireCard(ctx, id, canEdit);
	// No 'deleted' activity row: activity_logs cascade away with their card.
	const [result] = await written(ctx, [ctx.d1.delete(todos).where(eq(todos.id, id))], [boardId]);
	return { deleted: changed(result) };
};
