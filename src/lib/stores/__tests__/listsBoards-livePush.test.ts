/** @file src/lib/stores/__tests__/listsBoards-livePush.test.ts */
import { listsStore } from '../listsBoards.svelte';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ListFields } from '$lib/types/models';
import { call } from '$lib/api/call';

vi.mock('$env/static/public', () => ({}));

vi.mock('$lib/api/call', () => ({
	call: vi.fn()
}));

vi.mock('$app/environment', () => ({
	browser: true,
	dev: true,
	building: false,
	version: '1.0.0'
}));

vi.mock('../user.svelte', () => ({
	userStore: {
		user: { id: 'user-1', settings: {} },
		whenReady: async () => null,
		updateUser: vi.fn()
	}
}));

const localStorageMock = (() => {
	let store: Record<string, string> = {};
	return {
		getItem: (key: string) => store[key] ?? null,
		setItem: (key: string, value: string) => {
			store[key] = value;
		},
		removeItem: (key: string) => {
			delete store[key];
		},
		clear: () => {
			store = {};
		}
	};
})();
vi.stubGlobal('localStorage', localStorageMock);

// A live push (#278) can reload the lists while createList waits for its own call; the
// new list must still be there once, or the board's keyed {#each} throws each_key_duplicate.
describe('createList during a live reload', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		listsStore.reset();
	});

	it('keeps one copy when loadLists already brought the new list', async () => {
		const created = {
			id: 'list-new',
			name: 'New',
			board_id: 'board-1',
			sort_order: 1
		} as ListFields;
		let finishCreate: (row: ListFields) => void = () => {};
		vi.mocked(call).mockImplementation(((op: string) =>
			op === 'createList'
				? new Promise<ListFields>((resolve) => (finishCreate = resolve))
				: Promise.resolve([created])) as typeof call);

		const creating = listsStore.createList('New', 'board-1');
		await listsStore.loadLists(); // the push's reload lands first
		finishCreate(created);
		const result = await creating;

		expect(result.success).toBe(true);
		expect(listsStore.lists.filter((l) => l.id === 'list-new')).toHaveLength(1);
	});
});
