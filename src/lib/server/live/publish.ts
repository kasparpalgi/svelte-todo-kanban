/** @file src/lib/server/live/publish.ts */
// Tells the tabs watching a board or a bell that it changed (#278): one request to the
// Hub Durable Object after the write's batch, in `waitUntil`, so it never slows or fails
// the write. No D1 read: the channels come from ids the write already has.
import type { DurableObjectNamespace } from '@cloudflare/workers-types';
import { dev } from '$app/environment';
import { serverLog } from '$lib/server/log';

/** Publishes to channels; set on the op ctx by `opCtx` when the HUB binding exists. */
export type Live = (channels: string[]) => void;

export const boardChannel = (id: string) => `board:${id}`;
export const userChannel = (id: string) => `user:${id}`;
/** Every signed-in tab: an admin news post rings every bell. */
export const ALL = 'all';
/** Every Kanban runner (#282). */
export const RUNNERS = 'runners';

/** The HUB binding. `vite dev`'s platform proxy has one that cannot run the class, so none. */
export const hubNamespace = (platform: App.Platform | undefined) =>
	dev ? undefined : platform?.env?.HUB;

/** One Hub for the whole app: a tab's single socket carries its board and its bell. */
export const hubOf = (namespace: DurableObjectNamespace) =>
	namespace.get(namespace.idFromName('hub'));

/** Hands an upgrade request to the Hub: its socket then hears `channels`, which the caller
 * must have checked the client may hear. */
export async function connectHub(
	namespace: DurableObjectNamespace,
	request: Request,
	channels: string[]
): Promise<Response> {
	const hub = new URL('https://hub/connect');
	for (const channel of channels) hub.searchParams.append('channel', channel);
	try {
		const upgraded = await hubOf(namespace).fetch(hub.href, { headers: request.headers });
		// A fresh Response: SvelteKit may add cookie headers, and the Hub's are immutable.
		return new Response(null, {
			status: upgraded.status,
			webSocket: upgraded.webSocket
		} as ResponseInit);
	} catch (error) {
		serverLog.warn('live', 'Hub unreachable', String(error));
		return new Response('Live updates are unavailable', { status: 503 });
	}
}

export function livePublisher(platform: App.Platform | undefined): Live | undefined {
	const namespace = hubNamespace(platform);
	const ctx = platform?.ctx;
	if (!namespace || !ctx) return undefined;
	return (channels) => {
		const unique = [...new Set(channels)];
		if (!unique.length) return;
		try {
			const sent = hubOf(namespace)
				.fetch('https://hub/publish', { method: 'POST', body: JSON.stringify(unique) })
				.then((res) => {
					if (!res.ok) serverLog.warn('live', `publish answered ${res.status}`, unique);
				})
				.catch((error) => serverLog.warn('live', 'publish failed', String(error)));
			ctx.waitUntil(sent);
		} catch (error) {
			serverLog.warn('live', 'publish failed', String(error));
		}
	};
}

/** Publishes the boards a write stamped, skipping the null ids a card outside a list has. */
export function publishBoards(ctx: { live?: Live }, ids: (string | null | undefined)[]) {
	ctx.live?.(ids.filter((id): id is string => !!id).map(boardChannel));
}

/** Tells the runners that `repo` has a task to pick up, so none waits for its next poll (#282). */
export function wakeRunners(ctx: { live?: Live }, repo: string) {
	ctx.live?.([`${RUNNERS} ${repo}`]);
}
