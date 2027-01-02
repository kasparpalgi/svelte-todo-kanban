/** @file src/lib/api/__tests__/call.test.ts */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { loggingStore } from '$lib/stores/logging.svelte';
import { call } from '../call';

vi.mock('$lib/stores/logging.svelte', () => ({ loggingStore: { error: vi.fn() } }));

const respond = (status: number, body: unknown) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(JSON.stringify(body), { status }))
	);

describe('call', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('posts the input as JSON and returns data', async () => {
		respond(200, { data: { board: null, unread: 1 } });

		expect(await call('poll', {})).toEqual({ board: null, unread: 1 });
		const [url, init] = vi.mocked(fetch).mock.calls[0];
		expect(url).toBe('/api/data/poll');
		expect(init).toMatchObject({ method: 'POST', body: '{}' });
	});

	it('throws the AuthenticationError request() throws when signed out', async () => {
		respond(401, { error: 'Authentication required' });
		await expect(call('poll', {})).rejects.toMatchObject({
			name: 'AuthenticationError',
			message: 'Authentication required'
		});
	});

	it('sends a read or an update again after a 503, but never a create', async () => {
		vi.useFakeTimers();
		const answers = [new Response('error code: 1102', { status: 503 })];
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => answers.shift() ?? new Response('{"data":[]}', { status: 200 }))
		);
		const lists = call('getLists', {});
		await vi.runAllTimersAsync();
		expect(await lists).toEqual([]);
		expect(fetch).toHaveBeenCalledTimes(2);
		vi.useRealTimers();

		respond(503, {});
		const card = { listId: 'l', title: 't', sort_order: 1 };
		await expect(call('createTodo', card)).rejects.toMatchObject({ status: 503 });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('throws the server message with its status', async () => {
		respond(400, { error: 'Invalid input: boardId Invalid UUID' });
		await expect(call('poll', {})).rejects.toMatchObject({
			message: 'Invalid input: boardId Invalid UUID',
			status: 400
		});
	});

	it('reports a stopped Worker, not a failure our route has reported itself', async () => {
		const card = { listId: 'l', title: 't', sort_order: 1 };
		respond(500, { error: 'createTodo failed' });
		await expect(call('createTodo', card)).rejects.toThrow('createTodo failed');
		respond(503, {});
		await expect(call('createTodo', card)).rejects.toThrow('createTodo failed (503)');

		await vi.waitFor(() => expect(loggingStore.error).toHaveBeenCalled());
		const messages = vi.mocked(loggingStore.error).mock.calls.map(([, message]) => message);
		expect(new Set(messages)).toEqual(new Set(['createTodo failed (503)']));
	});
});
