/** @file src/lib/api/__tests__/planPass.test.ts */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true, dev: false }));
const call = vi.fn();
vi.mock('$lib/api/call', () => ({ call: (...a: unknown[]) => call(...a) }));
vi.mock('$lib/stores/logging.svelte', () => ({ loggingStore: { warn: vi.fn() } }));
const updateTodo = vi.fn();
vi.mock('$lib/stores/todos.svelte', () => ({ todosStore: { updateTodo } }));

const { runPlanPass } = await import('../planPass');
const card = (content: string, list = 'l1') => ({ content, list: { id: list } });
const plan = (body: unknown, status = 200) =>
	vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
	call.mockReset();
	updateTodo.mockReset().mockResolvedValue({ success: true });
	plan({ changed: true, content: 'Plan' });
});

describe('runPlanPass', () => {
	it('writes the plan onto the unchanged card', async () => {
		call.mockResolvedValue(card('note'));
		expect(await runPlanPass('t1', 'note', 'T')).toBe('planned');
		expect(updateTodo).toHaveBeenCalledWith('t1', { content: 'Plan' });
	});

	it('keeps what was written, moved or deleted while Claude was thinking', async () => {
		for (const now of [card('note, and more'), card('note', 'agents'), null]) {
			call.mockResolvedValueOnce(card('note')).mockResolvedValueOnce(now);
			expect(await runPlanPass('t1', 'note', 'T')).toBe('edited meanwhile');
		}
		expect(updateTodo).not.toHaveBeenCalled();
	});

	it('leaves the card alone when planning fails', async () => {
		call.mockResolvedValue(card('note'));
		plan({ error: 'x' }, 502);
		expect(await runPlanPass('t1', 'note', 'T')).toBe('failed');
		expect(updateTodo).not.toHaveBeenCalled();
	});
});
