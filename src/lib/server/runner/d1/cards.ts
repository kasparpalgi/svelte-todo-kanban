/** @file src/lib/server/runner/d1/cards.ts */
// The runner's boards and cards on D1 (#247). A repo matches `boards.github_repo` exactly
// (ignoring case) — on Hasura it was a substring of the JSON, so `o/app` also found
// `o/app-2`. createCard sets the alias the Postgres trigger `set_todo_alias` did.
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { D1 } from '$lib/server/db';
import { aliasBase, nextFree, prefixRange } from '$lib/server/db/rules';
import { boards as boardTable, lists, todos } from '$lib/server/db/schema';
import { publishBoards } from '$lib/server/live/publish';
import { OpError, type Ctx } from '$lib/server/ops/op';
import { githubJson, githubRepo } from '$lib/server/ops/d1/boardRows';
import { inChunks, iso, sameText } from '$lib/server/ops/d1/sql';
import type { RunnerD1Run } from './types';

export const board: RunnerD1Run<'board'> = async ({ d1 }, { repo }) => {
	const row = await d1.query.boards.findFirst({
		where: sameText(boardTable.github_repo, repo),
		columns: { id: true, user_id: true },
		with: { lists: { columns: { id: true, name: true }, orderBy: [asc(lists.sort_order)] } }
	});
	return row ?? null;
};

export const boards: RunnerD1Run<'boards'> = async ({ d1 }) => {
	const { id, name, github_repo, client_id, archived_at } = boardTable;
	const rows = await d1
		.select({ id, name, github_repo, client_id, archived_at })
		.from(boardTable)
		.where(isNotNull(github_repo))
		.orderBy(sql`${name} collate nocase`);
	return rows.map(({ github_repo, ...b }) => ({ ...b, github: githubJson(github_repo) }));
};

export const setBoardGithub: RunnerD1Run<'setBoardGithub'> = async ({ d1 }, { id, github }) => {
	let repo: string | null;
	try {
		repo = githubRepo(github);
	} catch {
		throw new OpError(400, 'github is not JSON');
	}
	const [row] = await d1
		.update(boardTable)
		.set({ github_repo: repo })
		.where(eq(boardTable.id, id))
		.returning({ id: boardTable.id });
	if (!row) throw new OpError(404, 'Board not found');
	return row;
};

export const cards: RunnerD1Run<'cards'> = async ({ d1 }, { ids, paths }) => {
	const column = ids ? todos.id : todos.task_file_path;
	const wanted = [...new Set(ids ?? paths ?? [])].map((value) => ({ value }));
	if (!wanted.length) return [];
	// Bound one by one, not through `inList`: `json_each` counts a row read per value on top of
	// the index lookup, and the runners' sweep was the biggest reader of all (#291).
	const chunks = await d1.batch(
		inChunks(wanted, (chunk) =>
			d1
				.select({
					id: todos.id,
					task_file_path: todos.task_file_path,
					created_at: todos.created_at,
					listName: lists.name
				})
				.from(todos)
				.leftJoin(lists, eq(lists.id, todos.list_id))
				.where(
					inArray(
						column,
						chunk.map((c) => c.value)
					)
				)
		)
	);
	const age = (c: { created_at: string | null; id: string }) => `${c.created_at ?? ''} ${c.id}`;
	return chunks
		.flat()
		.sort((a, b) => (age(a) < age(b) ? -1 : 1))
		.map(({ id, task_file_path, listName }) => ({
			id,
			task_file_path,
			list: listName === null ? null : { name: listName }
		}));
};

/** `generate_unique_alias_for_user_todo`: the title's alias, numbered when this user has it. */
export async function todoAlias(d1: D1, userId: string, title: string) {
	const base = aliasBase(title, 'todo');
	const [from, to] = prefixRange(base);
	const taken = await d1
		.select({ alias: todos.alias })
		.from(todos)
		.where(
			and(eq(todos.user_id, userId), sql`${todos.alias} >= ${from}`, sql`${todos.alias} < ${to}`)
		);
	return nextFree(
		base,
		taken.map((r) => r.alias)
	);
}

/** `boards.changed_at` on the board the card is on, in the write's batch: the poll
 * compares only that stamp, so a runner write must move it as an app write does. Returns
 * the board's id, which `tell` publishes to the tabs on it (#278) without another read. */
export const stampCard = (d1: D1, todoId: string) =>
	d1
		.update(boardTable)
		.set({ changed_at: new Date().toISOString() })
		.where(
			inArray(
				boardTable.id,
				d1
					.select({ id: lists.board_id })
					.from(lists)
					.innerJoin(todos, eq(todos.list_id, lists.id))
					.where(eq(todos.id, todoId))
			)
		)
		.returning({ id: boardTable.id });

/** Tells the tabs on the boards `stampCard` returned. */
export const tell = (ctx: Ctx, ...stamped: { id: string }[][]) =>
	publishBoards(
		ctx,
		stamped.flat().map((board) => board.id)
	);

export const createCard: RunnerD1Run<'createCard'> = async (ctx, card) => {
	const { d1 } = ctx;
	const id = crypto.randomUUID();
	const alias = await todoAlias(d1, card.user_id, card.title);
	const [, stamped] = await d1.batch([
		d1.insert(todos).values({ ...card, id, alias }),
		stampCard(d1, id)
	]);
	tell(ctx, stamped);
	return { id };
};

export const updateCard: RunnerD1Run<'updateCard'> = async (ctx, { id, set }) => {
	const { d1 } = ctx;
	const { github_synced_at: synced, ...rest } = set;
	const values = { ...rest, ...(synced !== undefined && { github_synced_at: iso(synced) }) };
	// `updated_at` comes from the schema's $onUpdateFn, as the Postgres trigger did.
	const update = d1.update(todos).set(values).where(eq(todos.id, id));
	// A move to another board stamps the board it leaves as well as the one it lands on.
	if (set.list_id) {
		const [left, result, landed] = await d1.batch([stampCard(d1, id), update, stampCard(d1, id)]);
		tell(ctx, left, landed);
		return { updated: result.meta.changes > 0 };
	}
	const [result, stamped] = await d1.batch([update, stampCard(d1, id)]);
	tell(ctx, stamped);
	return { updated: result.meta.changes > 0 };
};

export const deleteCard: RunnerD1Run<'deleteCard'> = async (ctx, { id }) => {
	const { d1 } = ctx;
	const [stamped, result] = await d1.batch([
		stampCard(d1, id),
		d1.delete(todos).where(eq(todos.id, id))
	]);
	tell(ctx, stamped);
	return { deleted: result.meta.changes > 0 };
};

export const claimCard: RunnerD1Run<'claimCard'> = async (ctx, { id, machine }) => {
	const { d1 } = ctx;
	const free = or(isNull(todos.agent_machine), sameText(todos.agent_machine, machine));
	const [result, stamped] = await d1.batch([
		d1
			.update(todos)
			.set({ agent_machine: machine })
			.where(and(eq(todos.id, id), free)),
		stampCard(d1, id)
	]);
	tell(ctx, stamped);
	return { claimed: result.meta.changes === 1 };
};

export const releaseCard: RunnerD1Run<'releaseCard'> = async (ctx, { id, machine }) => {
	const { d1 } = ctx;
	const [result, stamped] = await d1.batch([
		d1
			.update(todos)
			.set({ agent_machine: null })
			.where(and(eq(todos.id, id), sameText(todos.agent_machine, machine))),
		stampCard(d1, id)
	]);
	tell(ctx, stamped);
	return { released: result.meta.changes === 1 };
};
