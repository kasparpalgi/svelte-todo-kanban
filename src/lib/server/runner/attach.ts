/** @file src/lib/server/runner/attach.ts */
// The card lookup and the `uploads` row behind /api/runner/upload, on D1 (#247).
import { and, eq } from 'drizzle-orm';
import { boards, lists, todos, uploads, user_secrets } from '$lib/server/db/schema';
import type { Ctx } from '$lib/server/ops/op';

type Settings = Record<string, unknown> | null;

/** The card's board owner and the settings that hold their R2 token; null when no such card. */
export async function cardOwner(ctx: Ctx, todoId: string) {
	const [row] = await ctx.d1
		.select({ owner: boards.user_id, r2: user_secrets.value })
		.from(todos)
		.innerJoin(lists, eq(lists.id, todos.list_id))
		.innerJoin(boards, eq(boards.id, lists.board_id))
		.leftJoin(
			user_secrets,
			and(eq(user_secrets.user_id, boards.user_id), eq(user_secrets.name, 'r2'))
		)
		.where(eq(todos.id, todoId));
	// D1 keeps the tokens in user_secrets; getR2Credentials reads `settings.tokens.r2`.
	const settings: Settings = row?.r2 ? { tokens: { r2: row.r2 } } : null;
	return row ? { owner: row.owner, settings } : null;
}

export async function addUpload(ctx: Ctx, todoId: string, url: string) {
	await ctx.d1.insert(uploads).values({ id: crypto.randomUUID(), todo_id: todoId, url });
}
