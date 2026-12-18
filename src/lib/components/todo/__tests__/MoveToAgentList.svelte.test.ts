/** @file src/lib/components/todo/__tests__/MoveToAgentList.svelte.test.ts */
// The one-click move to the agent list (#282): offered on every other list, named after it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { BoardTodo } from '$lib/types/todo';

const { board } = vi.hoisted(() => ({
	board: { id: 'b', settings: {} as { agent_list_id?: string } }
}));
vi.mock('$lib/stores/listsBoards.svelte', () => ({
	listsStore: {
		boardById: (id: string) => (id === 'b' ? board : undefined),
		lists: [
			{ id: 'backlog', name: 'Backlog' },
			{ id: 'agent', name: 'TODO' }
		]
	}
}));
vi.mock('$lib/i18n', async () => {
	const { readable } = await import('svelte/store');
	return { t: readable((key: string, vars: { list: string }) => `${key} ${vars.list}`) };
});

import MoveToAgentList from '../MoveToAgentList.svelte';

const card = (listId: string, completed_at: string | null = null) =>
	({ id: 't', completed_at, list: { id: listId, name: listId, board: { id: 'b' } } }) as BoardTodo;

const show = (todo: BoardTodo) => {
	const onMove = vi.fn();
	return { onMove, ...render(MoveToAgentList, { todo, onMove }) };
};

describe('MoveToAgentList', () => {
	beforeEach(() => {
		board.settings = { agent_list_id: 'agent' };
	});

	it('moves a backlog card to the agent list with one click', async () => {
		const { onMove, getByRole } = show(card('backlog'));
		await getByRole('button', { name: 'card.move_to_list TODO' }).click();
		expect(onMove).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'agent' }));
	});

	it('shows nothing on the agent list itself, for a done card, or without an agent list', () => {
		expect(show(card('agent')).container.querySelector('button')).toBeNull();
		expect(show(card('backlog', '2026-12-01')).container.querySelector('button')).toBeNull();
		board.settings = {};
		expect(show(card('backlog')).container.querySelector('button')).toBeNull();
	});
});
