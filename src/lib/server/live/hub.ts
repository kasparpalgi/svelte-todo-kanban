/** @file src/lib/server/live/hub.ts */
// The Durable Object behind instant board updates (#278). Every open tab keeps one
// WebSocket here, tagged with the channels /api/live allowed it (`board:<id>`, `user:<id>`,
// `all`); a write POSTs the channels it touched and each socket on them gets the channel
// name, then polls. Each Kanban runner holds one too, on `runners` (#282). Hibernation API:
// idle sockets cost no duration, and the client's "ping" is answered without waking the object.
//
// Wrangler bundles this file straight from .svelte-kit/cloudflare/_worker.js (see
// scripts/worker-exports.mjs), outside Vite: no `$lib` imports. A plain class, not
// `extends DurableObject`: a fetch-only object needs no RPC, and Node tests can load it.
import type * as CF from '@cloudflare/workers-types';

// Workers runtime globals; this app's TypeScript sees the DOM's instead.
declare const WebSocketPair: typeof CF.WebSocketPair;
declare const WebSocketRequestResponsePair: typeof CF.WebSocketRequestResponsePair;

/** A tag is 256 characters at most and a socket carries 10 at most. */
const MAX_TAGS = 10;

export class Hub {
	constructor(private readonly ctx: CF.DurableObjectState) {
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	/** `GET ?channel=…` with Upgrade: websocket connects; `POST` a JSON channel list publishes.
	 * What follows a space in a channel is for its listeners: `runners o/app` goes to `runners`. */
	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('Upgrade') === 'websocket') {
			const channels = new URL(request.url).searchParams.getAll('channel');
			const [client, server] = Object.values(new WebSocketPair());
			this.ctx.acceptWebSocket(server, channels.slice(0, MAX_TAGS));
			return new Response(null, { status: 101, webSocket: client } as ResponseInit);
		}
		const channels: string[] = await request.json();
		let sent = 0;
		for (const channel of channels) {
			for (const socket of this.ctx.getWebSockets(channel.split(' ')[0])) {
				try {
					socket.send(channel);
					sent++;
				} catch {
					// Closing as we send: its tab reconnects and polls.
				}
			}
		}
		return new Response(String(sent));
	}
}
