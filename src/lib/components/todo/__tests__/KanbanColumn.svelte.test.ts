/** @file src/lib/components/todo/__tests__/KanbanColumn.svelte.test.ts */
// No way to create a card on the agent list: an agent would start on it half-written (#285).
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

vi.mock('$lib/stores/listsBoards.svelte', () => ({
	listsStore: {
		canEditSelectedBoard: true,
		isAgentList: (l: { id: string }) => l.id === 'agent'
	}
}));
vi.mock('$lib/stores/todos.svelte', () => ({ todosStore: {} }));
vi.mock('../TodoItem.svelte', () => ({ default: () => {} }));
vi.mock('$lib/i18n', async () => {
	const { readable } = await import('svelte/store');
	return { t: readable((key: string) => key) };
});

import KanbanColumn from '../KanbanColumn.svelte';

const show = (id: string, todos: unknown[]) =>
	render(KanbanColumn, {
		list: { id, name: id },
		todos,
		draggedTodo: null,
		dropTarget: null,
		onDragStart: vi.fn(),
		onDragEnd: vi.fn(),
		onMoveCard: vi.fn(),
		onDelete: vi.fn()
	} as never).container;

describe('KanbanColumn', () => {
	it.each([[[]], [[{ id: 't' }]]])('offers adding on other lists only (cards: %j)', (todos) => {
		const other = show('backlog', todos);
		expect(other.querySelector('input, .lucide-plus')).not.toBeNull();
		expect(other.textContent).not.toContain('todo.agent_list_no_add');

		const agent = show('agent', todos);
		expect(agent.querySelector('input, .lucide-plus')).toBeNull();
		expect(agent.textContent).toContain('todo.agent_list_no_add');
	});
});
