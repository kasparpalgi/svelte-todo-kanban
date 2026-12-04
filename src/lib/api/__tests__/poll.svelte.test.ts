/** @file src/lib/api/__tests__/poll.svelte.test.ts */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { call } from '../call';
import { POLL_MS, SAFETY_POLL_MS, watchPoll } from '../poll';
import { FakeSocket } from './fakeSocket';

vi.mock('../call', () => ({ call: vi.fn() }));
vi.mock('$app/environment', () => ({ browser: true, dev: true, building: false, version: '1' }));

const setHidden = (hidden: boolean) =>
	Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });

describe('watchPoll', () => {
	const stops: (() => void)[] = [];

	beforeEach(() => {
		vi.useFakeTimers();
		vi.mocked(call).mockReset();
		vi.mocked(call).mockResolvedValue({ board: 'fp', unread: 2 });
		vi.stubGlobal('WebSocket', FakeSocket);
		FakeSocket.all = [];
		FakeSocket.pong = true;
		setHidden(false);
	});

	afterEach(() => {
		stops.splice(0).forEach((stop) => stop());
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('sends one request every 30 s for all watchers, with the watched board', async () => {
		const board = vi.fn();
		const bell = vi.fn();
		stops.push(watchPoll({ boardId: () => 'b1', onResult: board }), watchPoll({ onResult: bell }));

		await vi.advanceTimersByTimeAsync(POLL_MS);

		expect(call).toHaveBeenCalledTimes(1);
		expect(call).toHaveBeenCalledWith('poll', { boardId: 'b1' });
		expect(board).toHaveBeenCalledWith({ boardId: 'b1', board: 'fp', unread: 2 });
		expect(bell).toHaveBeenCalledWith({ boardId: 'b1', board: 'fp', unread: 2 });
	});

	it('skips while the tab is hidden and polls as soon as it is visible again', async () => {
		stops.push(watchPoll({ onResult: vi.fn() }));
		setHidden(true);
		await vi.advanceTimersByTimeAsync(POLL_MS * 3);
		expect(call).not.toHaveBeenCalled();

		setHidden(false);
		document.dispatchEvent(new Event('visibilitychange'));
		await vi.advanceTimersByTimeAsync(0);
		expect(call).toHaveBeenCalledWith('poll', {});
	});

	it('stops when the last watcher leaves', async () => {
		const stop = watchPoll({ onResult: vi.fn() });
		stop();
		await vi.advanceTimersByTimeAsync(POLL_MS * 2);
		expect(call).not.toHaveBeenCalled();
	});

	it('with the live socket up, polls on a push and only every 5 min otherwise', async () => {
		stops.push(watchPoll({ boardId: () => 'b1', onResult: vi.fn() }));
		await vi.advanceTimersByTimeAsync(0);
		const socket = FakeSocket.last();
		expect(socket.url).toMatch(/\/api\/live\?board=b1$/);
		socket.accept();

		await vi.advanceTimersByTimeAsync(POLL_MS * 2);
		expect(call).not.toHaveBeenCalled();
		socket.push('board:b1');
		await vi.advanceTimersByTimeAsync(0);
		expect(call).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(SAFETY_POLL_MS);
		expect(call).toHaveBeenCalledTimes(2);
	});

	it('falls back to the 30 s poll while the socket is down', async () => {
		stops.push(watchPoll({ onResult: vi.fn() }));
		await vi.advanceTimersByTimeAsync(0);
		FakeSocket.last().accept();
		FakeSocket.last().drop();
		await vi.advanceTimersByTimeAsync(POLL_MS);
		expect(call).toHaveBeenCalledTimes(1);
	});

	it('a push during a poll in flight polls once more after it', async () => {
		let answer: (v: unknown) => void = () => {};
		vi.mocked(call).mockImplementationOnce(() => new Promise((r) => (answer = r as (v: unknown) => void)));
		stops.push(watchPoll({ onResult: vi.fn() }));
		await vi.advanceTimersByTimeAsync(0);
		const socket = FakeSocket.last();
		socket.accept();
		socket.push('user:me');
		socket.push('user:me');
		socket.push('user:me');
		expect(call).toHaveBeenCalledTimes(1);
		answer({ board: null, unread: 1 });
		await vi.advanceTimersByTimeAsync(0);
		expect(call).toHaveBeenCalledTimes(2);
	});
});
