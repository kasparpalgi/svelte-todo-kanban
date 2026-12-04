/** @file src/routes/api/live/+server.ts */
// GET /api/live?board=<id> with Upgrade: websocket: the tab's one socket for instant
// updates (#278). Signed-in only. The channels come from here, never from the client: the
// user's bell, `all`, and the board only if the user may read it. The socket itself lives
// in the Hub Durable Object (src/lib/server/live/hub.ts).
import { text } from '@sveltejs/kit';
import { boardRole, canRead } from '$lib/server/access';
import { ALL, boardChannel, hubNamespace, hubOf, userChannel } from '$lib/server/live/publish';
import { serverLog } from '$lib/server/log';
import { opCtx } from '$lib/server/ops/run';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, request, locals, platform }) => {
	if (request.headers.get('Upgrade') !== 'websocket') {
		return text('Expected a WebSocket upgrade', { status: 426 });
	}
	const namespace = hubNamespace(platform);
	if (!namespace) return text('Live updates are off here', { status: 503 });
	const userId = (await locals.auth())?.user?.id;
	if (!userId) return text('Authentication required', { status: 401 });

	const hub = new URL('https://hub/connect');
	for (const channel of [userChannel(userId), ALL]) hub.searchParams.append('channel', channel);
	const boardId = url.searchParams.get('board');
	if (boardId) {
		if (!canRead(await boardRole(opCtx(userId, platform), boardId))) {
			return text('Not allowed on this board', { status: 403 });
		}
		hub.searchParams.append('channel', boardChannel(boardId));
	}

	try {
		const upgraded = await hubOf(namespace).fetch(hub.href, { headers: request.headers });
		// A fresh Response: SvelteKit may add cookie headers, and the Hub's are immutable.
		return new Response(null, {
			status: upgraded.status,
			webSocket: upgraded.webSocket
		} as ResponseInit);
	} catch (error) {
		serverLog.warn('api/live', 'Hub unreachable', String(error));
		return text('Live updates are unavailable', { status: 503 });
	}
};
