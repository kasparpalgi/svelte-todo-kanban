<!-- @file src/lib/components/todo/MoveToAgentList.svelte -->
<script lang="ts">
	// One click from any other list to the board's agent list, where a runner picks the card
	// up (#282). Nothing on a board without an agent list, or once the card is on it.
	import { t } from '$lib/i18n';
	import { listsStore } from '$lib/stores/listsBoards.svelte';
	import { Button } from '$lib/components/ui/button';
	import { ListTodo } from 'lucide-svelte';
	import type { BoardTodo } from '$lib/types/todo';

	type Props = {
		todo: BoardTodo;
		disabled?: boolean;
		onMove: (list: { id: string; name: string }) => void;
	};
	let { todo, disabled = false, onMove }: Props = $props();

	const list = $derived.by(() => {
		const id = listsStore.boardById(todo.list?.board?.id)?.settings?.agent_list_id;
		if (!id || id === todo.list?.id || todo.completed_at) return undefined;
		return listsStore.lists.find((l) => l.id === id);
	});
</script>

{#if list}
	<Button
		variant="secondary"
		size="sm"
		{disabled}
		title={$t('card.move_to_list_hint', { list: list.name })}
		onclick={() => onMove(list)}
	>
		<ListTodo class="h-4 w-4" />
		{$t('card.move_to_list', { list: list.name })}
	</Button>
{/if}
