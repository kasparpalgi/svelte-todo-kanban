<!-- @file src/lib/components/todo/FilterSearch.svelte -->
<!-- The filters sidebar's search: by title, GitHub issue number or content (#288). -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { t } from '$lib/i18n';
	import { todoFilteringStore } from '$lib/stores/todoFiltering.svelte';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { actionState } from '$lib/stores/states.svelte';
	import { userStore } from '$lib/stores/user.svelte';
	import { Input } from '$lib/components/ui/input';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Search } from 'lucide-svelte';

	/** Up to this many results, the board scrolls to them. */
	const FEW_RESULTS = 5;

	let searchTerm = $state(todoFilteringStore.filters.search || '');
	let searchInput = $state<HTMLInputElement | null>(null);
	const searchContentEnabled = $derived(!!todoFilteringStore.filters.searchContent);

	const resultAliases = $derived(
		todoFilteringStore.filters.search
			? todoFilteringStore.filterTodos(todosStore.todos, userStore.user?.id).map((t) => t.alias)
			: []
	);
	const onlyResult = $derived(resultAliases.length === 1 ? resultAliases[0] : null);
	// A string, so a background refresh that finds the same cards doesn't scroll again
	const fewResultLinks = $derived(
		resultAliases.length <= FEW_RESULTS
			? resultAliases
					.filter(Boolean)
					.map((alias) => `[data-board-container] a[href$="?card=${alias}"]`)
					.join(',')
			: ''
	);

	$effect(() => {
		if (!fewResultLinks) return;
		// The first match on the board: the leftmost list's topmost card
		document
			.querySelector(fewResultLinks)
			?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'start' });
	});

	// Keep the input in sync when the search filter is cleared elsewhere (banner, board switch)
	$effect(() => {
		if (!todoFilteringStore.filters.search) untrack(() => (searchTerm = ''));
	});

	// Ctrl/Cmd+F opens the sidebar and asks for the search field to be focused
	$effect(() => {
		if (actionState.focusFilterSearch && searchInput) {
			searchInput.focus();
			searchInput.select();
			actionState.focusFilterSearch = false;
		}
	});

	/** Enter opens the only result; the board page then clears the filters. */
	function handleKeydown(event: KeyboardEvent) {
		const term = searchTerm.trim();
		if (event.key !== 'Enter' || !term) return;
		todoFilteringStore.setFilter('search', term); // Enter can beat the typing debounce
		if (onlyResult) goto(`?card=${onlyResult}`, { noScroll: true });
	}

	function handleSearchContentToggle() {
		if (!searchContentEnabled) {
			todoFilteringStore.setFilter('searchContent', true);
		} else {
			todoFilteringStore.clearFilter('searchContent');
		}
	}
</script>

<div class="space-y-2">
	<label for="filter-search" class="text-sm font-medium">{$t('filters.search')}</label>
	<div class="relative">
		<Search class="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
		<Input
			id="filter-search"
			type="text"
			placeholder={$t('filters.search_placeholder')}
			bind:ref={searchInput}
			bind:value={searchTerm}
			oninput={() => todoFilteringStore.setSearchFilter(searchTerm)}
			onkeydown={handleKeydown}
			class="pl-9"
		/>
	</div>
	<div role="status">
		{#if onlyResult}
			<p class="rounded-md bg-primary/10 px-3 py-2 text-sm font-medium">
				{$t('filters.one_result')}
			</p>
		{/if}
	</div>
	<div class="flex items-center gap-2 pl-1">
		<Checkbox
			id="search-content"
			checked={searchContentEnabled}
			onCheckedChange={handleSearchContentToggle}
		/>
		<label for="search-content" class="cursor-pointer text-sm text-muted-foreground select-none">
			{$t('filters.search_content')}
		</label>
	</div>
</div>
