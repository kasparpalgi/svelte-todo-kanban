/** @file src/lib/server/live/__tests__/hub.test.ts */
// The Hub sends each channel's name to the sockets tagged with it (#278).
import { describe, expect, it, vi } from 'vitest';
import { Hub } from '../hub';

vi.stubGlobal('WebSocketRequestResponsePair', class {});

function hub(tagged: Record<string, { send: (m: string) => void }[]>) {
	const ctx = {
		setWebSocketAutoResponse: vi.fn(),
		acceptWebSocket: vi.fn(),
		getWebSockets: vi.fn((tag: string) => tagged[tag] ?? [])
	};
	return { ctx, hub: new Hub(ctx as never) };
}

const publish = (channels: string[]) =>
	new Request('https://hub/publish', { method: 'POST', body: JSON.stringify(channels) });

describe('Hub', () => {
	it('answers pings without waking: an auto-response is set', () => {
		expect(hub({}).ctx.setWebSocketAutoResponse).toHaveBeenCalledOnce();
	});

	it('sends the channel name to its sockets only, and survives a closing one', async () => {
		const onBoard = { send: vi.fn() };
		const closing = {
			send: vi.fn(() => {
				throw new Error('closed');
			})
		};
		const elsewhere = { send: vi.fn() };
		const { hub: h } = hub({ 'board:1': [onBoard, closing], 'board:2': [elsewhere] });
		const res = await h.fetch(publish(['board:1', 'user:9']));
		expect(await res.text()).toBe('1');
		expect(onBoard.send).toHaveBeenCalledWith('board:1');
		expect(elsewhere.send).not.toHaveBeenCalled();
	});

	it('routes `runners <repo>` by its first word and sends it whole (#282)', async () => {
		const runner = { send: vi.fn() };
		await hub({ runners: [runner] }).hub.fetch(publish(['runners o/app']));
		expect(runner.send).toHaveBeenCalledExactlyOnceWith('runners o/app');
	});
});
