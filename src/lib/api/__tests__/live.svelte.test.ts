/** @file src/lib/api/__tests__/live.svelte.test.ts */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { flushSync } from 'svelte';
import { MAX_FAILURES, PING_MS, startLive } from '../live.svelte';
import { FakeSocket } from './fakeSocket';

vi.mock('$app/environment', () => ({ browser: true, dev: true, building: false, version: '1' }));

const setHidden = (hidden: boolean) => {
	Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
	document.dispatchEvent(new Event('visibilitychange'));
};

describe('startLive', () => {
	const onChange = vi.fn();
	const onUp = vi.fn();
	let stop: () => void = () => {};
	let board = $state<string | null>('b1');

	function start() {
		stop = startLive({ board: () => board, onChange, onUp });
		flushSync();
		return FakeSocket.last();
	}

	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('WebSocket', FakeSocket);
		vi.spyOn(Math, 'random').mockReturnValue(1); // backoff without jitter
		FakeSocket.all = [];
		FakeSocket.pong = false;
		onChange.mockReset();
		onUp.mockReset();
		board = 'b1';
		setHidden(false);
	});

	afterEach(() => {
		stop();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('opens one socket for the board; a push calls onChange, a pong does not', () => {
		const ws = start();
		expect(FakeSocket.all).toHaveLength(1);
		expect(ws.url).toMatch(/^wss?:\/\/[^/]+\/api\/live\?board=b1$/);
		ws.accept();
		expect(onUp).toHaveBeenLastCalledWith(true);
		expect(onChange).not.toHaveBeenCalled();
		ws.push('board:b1');
		ws.push('pong');
		expect(onChange).toHaveBeenCalledOnce();
	});

	it('reconnects after a drop and catches up once it is back', async () => {
		start().accept();
		FakeSocket.last().drop();
		expect(onUp).toHaveBeenLastCalledWith(false);
		await vi.advanceTimersByTimeAsync(1000);
		expect(FakeSocket.all).toHaveLength(2);
		FakeSocket.last().accept();
		expect(onUp).toHaveBeenLastCalledWith(true);
		expect(onChange).toHaveBeenCalledOnce();
	});

	it('backs off on failures and gives up after MAX_FAILURES until the tab shows again', async () => {
		start().drop();
		for (let i = 1; i < MAX_FAILURES; i++) {
			await vi.advanceTimersByTimeAsync(Math.min(60_000, 1000 * 2 ** i) - 1);
			expect(FakeSocket.all).toHaveLength(i);
			await vi.advanceTimersByTimeAsync(1);
			expect(FakeSocket.all).toHaveLength(i + 1);
			FakeSocket.last().drop();
		}
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		expect(FakeSocket.all).toHaveLength(MAX_FAILURES);
		expect(onUp).not.toHaveBeenCalled();

		setHidden(false);
		expect(FakeSocket.all).toHaveLength(MAX_FAILURES + 1);
	});

	it('closes while hidden and reopens when visible', async () => {
		const ws = start();
		ws.accept();
		setHidden(true);
		expect(ws.closed).toBe(true);
		expect(onUp).toHaveBeenLastCalledWith(false);
		await vi.advanceTimersByTimeAsync(10 * 60_000);
		expect(FakeSocket.all).toHaveLength(1);
		setHidden(false);
		expect(FakeSocket.all).toHaveLength(2);
	});

	it('follows the board: another board reconnects with its id', () => {
		const first = start();
		first.accept();
		board = 'b2';
		flushSync();
		expect(first.closed).toBe(true);
		expect(FakeSocket.last().url).toMatch(/\?board=b2$/);
	});

	it('pings, and reopens a socket that stopped answering', async () => {
		const ws = start();
		ws.accept();
		await vi.advanceTimersByTimeAsync(PING_MS);
		expect(ws.sent).toEqual(['ping']);
		ws.push('pong');
		await vi.advanceTimersByTimeAsync(PING_MS);
		expect(ws.sent).toEqual(['ping', 'ping']);
		await vi.advanceTimersByTimeAsync(PING_MS); // no pong this time
		expect(ws.closed).toBe(true);
		expect(FakeSocket.all).toHaveLength(2);
	});
});
