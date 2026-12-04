/** @file src/lib/api/poll.ts */
// How a tab hears that the server changed (the open board, the notification bell), #278:
// the Hub pushes a channel name over the tab's WebSocket (`live.svelte.ts`) and the tab polls
// right then. The poll stays as the safety net: every 5 min while the socket is up, every
// 30 s while it is down, never while the tab is hidden. Every browser call counts against
// Workers Free's 100k requests a day.
import { SvelteSet } from 'svelte/reactivity';
import { browser } from '$app/environment';
import { call } from './call';
import { startLive } from './live.svelte';

export const POLL_MS = 30_000;
export const SAFETY_POLL_MS = 5 * 60_000;

export type PollResult = { boardId: string | null; board: string | null; unread: number };

export type PollWatcher = {
	/** The board this watcher wants a fingerprint for; null or undefined for none. */
	boardId?: () => string | null | undefined;
	onResult: (result: PollResult) => void;
};

// Reactive, so the live socket follows a board watcher that joins after it opened.
const watchers = new SvelteSet<PollWatcher>();
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;
let again = false;
let liveUp = false;
let stopLive: (() => void) | null = null;

const watchedBoard = () => [...watchers].map((w) => w.boardId?.()).find(Boolean) ?? null;

/** Polls now, unless the tab is hidden or offline. Concurrent calls share one request. */
export function pollNow(): Promise<void> {
	if (!browser || document.hidden || !navigator.onLine || watchers.size === 0) {
		return Promise.resolve();
	}
	inFlight ??= (async () => {
		const boardId = watchedBoard();
		try {
			const result = await call('poll', boardId ? { boardId } : {});
			for (const watcher of watchers) watcher.onResult({ boardId, ...result });
		} catch (error) {
			// Offline or signed out: the next tick tries again; nothing to log.
			console.debug('[poll] failed', error);
		} finally {
			inFlight = null;
			if (again) {
				again = false;
				void pollNow();
			}
		}
	})();
	return inFlight;
}

/** A push: poll, or poll once more after the one in flight, which may have read too early. */
function pollFresh() {
	if (inFlight) again = true;
	else void pollNow();
}

function schedule() {
	if (timer) clearTimeout(timer);
	timer = setTimeout(
		() => {
			schedule();
			void pollNow();
		},
		liveUp ? SAFETY_POLL_MS : POLL_MS
	);
}

function onVisibilityChange() {
	if (!document.hidden) void pollNow();
}

/** Starts receiving poll results; returns the function that stops it. */
export function watchPoll(watcher: PollWatcher): () => void {
	if (!browser) return () => {};
	watchers.add(watcher);
	if (!timer) {
		schedule();
		document.addEventListener('visibilitychange', onVisibilityChange);
		stopLive = startLive({
			board: watchedBoard,
			onChange: pollFresh,
			onUp: (up) => {
				liveUp = up;
				schedule();
			}
		});
	}
	return () => {
		watchers.delete(watcher);
		if (watchers.size > 0 || !timer) return;
		stopLive?.(); // first: its onUp(false) schedules a poll, cleared next
		stopLive = null;
		clearTimeout(timer);
		timer = null;
		document.removeEventListener('visibilitychange', onVisibilityChange);
	};
}
