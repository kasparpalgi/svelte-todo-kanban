/** @file src/lib/server/github/routeCards.ts */
// What the GitHub routes read from and write back to a card (#264). The read goes through
// the `getTodo` op first, so a card the caller cannot see is `null`; the writes check edit
// rights and stamp `boards.changed_at`, which the 30 s poll compares.
import { asc, eq, sql } from 'drizzle-orm';
import { canEdit, isMember } from '$lib/server/access';
import { comments, todos, users } from '$lib/server/db/schema';
import { requireCard, written } from '$lib/server/ops/d1/cardAccess';
import { githubJson } from '$lib/server/ops/d1/boardRows';
import { OpError, type UserCtx } from '$lib/server/ops/op';
import { callOp } from '$lib/server/ops/run';
import { isGithubRepo } from '$lib/utils/forge';

/** The card as the task-file and issue routes use it. `board.github` is the JSON text. */
export type GithubCard = {
	id: string;
	title: string;
	content: string | null;
	agent_model: string | null;
	agent_effort: string | null;
	agent_machine: string | null;
	agent_plan_first: boolean;
	agent_sessions: string | null;
	github_issue_number: number | null;
	task_file_path: string | null;
	comments: {
		content: string;
		created_at: string | null;
		user: { name: string | null; username: string } | null;
	}[];
	list: {
		id: string;
		board: {
			id: string;
			github: string | null;
			/** `owner/repo`, or `host/owner/repo` on Gitea: the name the runner knows it by. */
			repo: string | null;
			settings: Record<string, any>;
		} | null;
	} | null;
};

/** The card with its comments and board, or null when it is gone or the caller cannot read it. */
export async function githubCard(ctx: UserCtx, todoId: string): Promise<GithubCard | null> {
	try {
		if (!(await callOp('getTodo', ctx, { id: todoId }))) return null;
	} catch (err) {
		// A card the caller may not read is as good as gone: say nothing of it.
		if (err instanceof OpError && err.status === 403) return null;
		throw err;
	}
	const { d1 } = ctx;
	const card = await d1.query.todos.findFirst({
		where: eq(todos.id, todoId),
		columns: {
			id: true,
			title: true,
			content: true,
			agent_model: true,
			agent_effort: true,
			agent_machine: true,
			agent_plan_first: true,
			agent_sessions: true,
			github_issue_number: true,
			task_file_path: true
		},
		with: {
			list: {
				columns: { id: true },
				with: { board: { columns: { id: true, github_repo: true, settings: true } } }
			}
		}
	});
	if (!card) return null;
	const thread = await d1.query.comments.findMany({
		where: eq(comments.todo_id, todoId),
		orderBy: asc(comments.created_at),
		columns: { content: true, created_at: true },
		with: { user: { columns: { name: true, username: true } } }
	});
	const { list, ...rest } = card;
	const board = list?.board;
	return {
		...rest,
		comments: thread,
		list: list && {
			id: list.id,
			board: board
				? {
						id: board.id,
						// A Gitea board is the runner's to write to: to these routes it has no GitHub repo.
						github: isGithubRepo(board.github_repo) ? githubJson(board.github_repo) : null,
						repo: board.github_repo,
						settings: board.settings
					}
				: null
		}
	};
}

/** The caller's address, which decides a pinned machine where there is no session to read. */
export async function ownEmail(ctx: UserCtx) {
	const [row] = await ctx.d1
		.select({ email: users.email })
		.from(users)
		.where(eq(users.id, ctx.userId));
	return row?.email;
}

/** GitHub ids onto the card after an issue is created or synced. */
export async function markIssue(
	ctx: UserCtx,
	todoId: string,
	set: Partial<typeof todos.$inferInsert>
) {
	const { boardId } = await requireCard(ctx, todoId, canEdit);
	await written(ctx, [ctx.d1.update(todos).set(set).where(eq(todos.id, todoId))], [boardId]);
}

/** Notes that the card's issue is up to date. No board stamp and no push: nothing a tab
 * shows changed, and each one made every open tab reload the board after a save (#291). */
export async function markSynced(ctx: UserCtx, todoId: string) {
	await requireCard(ctx, todoId, canEdit);
	await ctx.d1
		.update(todos)
		.set({ github_synced_at: new Date().toISOString(), updated_at: sql`${todos.updated_at}` })
		.where(eq(todos.id, todoId));
}

/** The GitHub id onto the caller's own comment, once it is posted. */
export async function markComment(ctx: UserCtx, commentId: string, githubCommentId: number) {
	const set = { github_comment_id: githubCommentId, github_synced_at: new Date().toISOString() };
	const [row] = await ctx.d1
		.select({ todo_id: comments.todo_id, user_id: comments.user_id })
		.from(comments)
		.where(eq(comments.id, commentId));
	if (!row) throw new OpError(404, 'Comment not found');
	if (row.user_id !== ctx.userId) throw new OpError(403, 'Only the author syncs a comment');
	const { boardId } = await requireCard(ctx, row.todo_id, isMember);
	await written(
		ctx,
		[ctx.d1.update(comments).set(set).where(eq(comments.id, commentId))],
		[boardId]
	);
}

/** The task file path onto the card, with any other field that changes in the same step. */
export async function setTaskPath(
	ctx: UserCtx,
	id: string,
	path: string,
	more: Partial<typeof todos.$inferInsert> = {}
) {
	const { boardId } = await requireCard(ctx, id, canEdit);
	await written(
		ctx,
		[
			ctx.d1
				.update(todos)
				.set({ task_file_path: path, ...more })
				.where(eq(todos.id, id))
		],
		[boardId]
	);
}

/** A comment from the caller on the card, through the op, so the poll sees it. */
export const say = (ctx: UserCtx, todoId: string, content: string) =>
	callOp('createComment', ctx, { todoId, content }).catch((err) =>
		console.error('[github] comment failed:', err)
	);
