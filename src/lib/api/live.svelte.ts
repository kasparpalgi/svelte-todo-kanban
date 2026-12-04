/** @file src/lib/api/live.svelte.ts */
// One WebSocket per tab to /api/live (#278). The server sends a channel name when the
// watched board or the bell changed; `onChange` then polls. Closed while the tab is hidden
// (the poll catches up when it shows); reconnects with backoff, and gives up after a run of
// failures (signed out, or `vite dev` without the Hub) until the tab shows or the board changes.
import { untrack } from 'svelte';
import { browser } from '$app/environment';

export const PING_MS = 50_000;
export const MAX_FAILURES = 8;
const MAX_BACKOFF_MS = 60_000;

export type LiveOptions = {
	/** The board to subscribe to; read inside an effect, so a reactive getter is followed. */
	board: () => string | null | undefined;
	/** A push arrived, or the socket came back after a drop and may have missed some. */
	onChange: () => void;
	/** The socket opened (true) or closed (false). */
	onUp: (up: boolean) => void;
};

/** Opens the tab's live socket; returns the function that closes it for good. */
export function startLive({ board, onChange, onUp }: LiveOptions): () => void {
	if (!browser || typeof WebSocket === 'undefined') return () => {};
	let socket: WebSocket | null = null;
	let boardId: string | null = null;
	let up = false;
	let dropped = false;
	let failures = 0;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let ping: ReturnType<typeof setInterval> | undefined;

	const setUp = (next: boolean) => {
		if (up !== next) onUp((up = next));
	};

	function close() {
		clearTimeout(retry);
		clearInterval(ping);
		if (socket) {
			socket.onclose = null;
			socket.close();
			socket = null;
		}
		setUp(false);
	}

	function open() {
		close();
		if (document.hidden || !navigator.onLine || failures >= MAX_FAILURES) return;
		const url = new URL('/api/live', location.href);
		url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
		if (boardId) url.searchParams.set('board', boardId);
		const ws = (socket = new WebSocket(url));
		let alive = true;
		ws.onopen = () => {
			failures = 0;
			setUp(true);
			if (dropped) onChange();
			dropped = false;
			// A socket that a network change killed silently answers no ping: reopen it.
			ping = setInterval(() => {
				if (!alive) return open();
				alive = false;
				ws.send('ping');
			}, PING_MS);
		};
		ws.onmessage = ({ data }) => {
			alive = true;
			if (data !== 'pong') onChange();
		};
		ws.onclose = () => {
			socket = null;
			clearInterval(ping);
			if (up) dropped = true;
			else failures++;
			setUp(false);
			const backoff = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** failures);
			retry = setTimeout(open, backoff * (0.5 + Math.random() / 2));
		};
	}

	function resume() {
		if (document.hidden) return close();
		failures = 0;
		if (!socket) open();
	}

	document.addEventListener('visibilitychange', resume);
	window.addEventListener('online', resume);
	const stopEffect = $effect.root(() => {
		$effect(() => {
			const next = board() ?? null;
			if (next === boardId && socket) return;
			boardId = next;
			failures = 0;
			untrack(open); // only the board is a dependency, not what onUp reads
		});
	});

	return () => {
		stopEffect();
		document.removeEventListener('visibilitychange', resume);
		window.removeEventListener('online', resume);
		close();
	};
}
