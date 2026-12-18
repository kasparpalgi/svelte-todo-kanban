/** @file src/routes/api/runner/live/+server.ts */
// GET /api/runner/live with Upgrade: websocket and the runner's bearer token (#282): the one
// socket a Kanban runner holds open. It hears `runners <repo>` the moment a card's task file
// is queued in that repo, and answers "ping" with "pong". Missing one only costs the runner
// its normal poll.
import { text } from '@sveltejs/kit';
import { connectHub, hubNamespace, RUNNERS } from '$lib/server/live/publish';
import { isRunner } from '$lib/server/runner';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request, platform }) => {
	if (!isRunner(request)) return text('Not authorized', { status: 401 });
	if (request.headers.get('Upgrade') !== 'websocket') {
		return text('Expected a WebSocket upgrade', { status: 426 });
	}
	const namespace = hubNamespace(platform);
	if (!namespace) return text('Live updates are off here', { status: 503 });
	return connectHub(namespace, request, [RUNNERS]);
};
