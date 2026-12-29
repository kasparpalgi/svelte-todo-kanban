/** @file src/routes/api/data/[op]/+server.ts */
// The browser's data API: POST /api/data/<op> with the session cookie and a JSON
// body. Replaced direct browser → Hasura GraphQL (#226); runs on D1 (#235). The Chrome
// extension sends a bearer token instead, for its own few ops (#231).
import { json } from '@sveltejs/kit';
import { extensionUserId } from '$lib/server/extensionToken';
import { serverLog } from '$lib/server/log';
import { opLoaders, loadOp } from '$lib/server/ops/loaders';
import type { OpName } from '$lib/server/ops';
import { OpError } from '$lib/server/ops/op';
import { opCtx, runOp } from '$lib/server/ops/run';
import type { RequestHandler } from './$types';

const fail = (status: number, error: string) => json({ error }, { status });

export const POST: RequestHandler = async ({ params, request, locals, platform }) => {
	if (!Object.hasOwn(opLoaders, params.op)) return fail(404, `Unknown op: ${params.op}`);
	const name = params.op as OpName;
	const op = await loadOp(name);

	const userId =
		(await locals.auth())?.user?.id ?? (await extensionUserId(request, params.op)) ?? null;
	if (op.auth === 'user' && !userId) return fail(401, 'Authentication required');

	const body = await request.json().catch(() => undefined);
	const input = op.input.safeParse(body);
	if (!input.success) {
		const issue = input.error.issues[0];
		return fail(400, `Invalid input${issue ? `: ${issue.path.join('.')} ${issue.message}` : ''}`);
	}

	try {
		const ctx = opCtx(userId, platform);
		const data = await runOp(name, ctx, input.data);
		return json({ data, stamped: ctx.stamped });
	} catch (error) {
		if (error instanceof OpError) return fail(error.status, error.message);
		serverLog.error('api/data', `${params.op} failed`, error);
		return fail(500, `${params.op} failed`);
	}
};
