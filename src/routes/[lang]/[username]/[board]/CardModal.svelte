<!-- @file src/routes/[lang]/[username]/[board]/CardModal.svelte -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { commentsStore } from '$lib/stores/comments.svelte';
	import { t, locale } from '$lib/i18n';
	import { Card } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { CircleAlert } from 'lucide-svelte';
	import CardLoading from '$lib/components/card/CardLoading.svelte';
	import CardDetailView from '$lib/components/todo/CardDetailView.svelte';
	import CardReadOnlyView from '$lib/components/todo/CardReadOnlyView.svelte';
	import { listsStore } from '$lib/stores/listsBoards.svelte';
	import type { BoardTodo } from '$lib/types/todo';

	let { cardAlias, lang, onClose }: { cardAlias: string; lang: string; onClose: () => void } =
		$props();

	let todo = $state<BoardTodo | null>(null);
	let loading = $state(true);
	let isClosing = $state(false);
	const canEdit = $derived(listsStore.canEditSelectedBoard);
	let cardDetailView = $state<{ save: () => Promise<void> } | undefined>(undefined);

	$effect(() => {
		locale.set(lang);
	});

	$effect(() => {
		const foundTodo = todosStore.todos.find((t) => t.alias === cardAlias);
		if (foundTodo && todo) {
			todo = foundTodo;
		}
	});

	onMount(async () => {
		if (!todosStore.initialized && !todosStore.loading) {
			await todosStore.loadTodosInitial();
		}

		while (todosStore.loading) {
			await new Promise((resolve) => setTimeout(resolve, 50));
		}

		const foundTodo = todosStore.todos.find((t) => t.alias === cardAlias);
		if (foundTodo) {
			// The board holds no full body (#211); the editor needs it before it mounts
			const [full] = await Promise.all([
				todosStore.loadTodoDetails(foundTodo.id),
				commentsStore.loadComments(foundTodo.id)
			]);
			todo = full ?? foundTodo;
		}
		loading = false;
	});

	function closeModal() {
		isClosing = true;
		commentsStore.reset();
		setTimeout(() => {
			onClose();
		}, 50);
	}

	function handleBackdropClick(event: MouseEvent) {
		const target = event.target as HTMLElement;
		if (!target.closest('[data-card-modal]')) {
			closeModal();
		}
	}

	async function handleSave() {
		if (!canEdit) return;
		if (cardDetailView) {
			await cardDetailView.save();
		} else {
			console.error('CardModal: cardDetailView instance NOT found!');
		}
	}

	/** Ctrl/Cmd+Enter or Ctrl/Cmd+S: save the card and close it. */
	function isSaveShortcut(e: KeyboardEvent) {
		return (e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'Enter' || e.code === 'KeyS');
	}

	async function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			closeModal();
		} else if (isSaveShortcut(event)) {
			event.preventDefault(); // not the browser's "Save page as"
			if (canEdit) await handleSave();
			else closeModal();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm transition-opacity duration-200"
	class:opacity-0={isClosing}
	class:pointer-events-none={isClosing}
	onclick={handleBackdropClick}
	onkeydown={(e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			closeModal();
		}
	}}
	role="button"
	tabindex="-1"
>
	<div class="fixed inset-4 z-50 overflow-auto md:inset-8 lg:inset-16">
		<div
			class="mx-auto max-w-4xl"
			onclick={(e) => e.stopPropagation()}
			onkeydown={(e) => {
				// Stop propagation except Esc & the save shortcuts (modal's main keydown will handle)
				if (e.key !== 'Escape' && !isSaveShortcut(e)) {
					e.stopPropagation();
				}
			}}
			role="dialog"
			tabindex="-1"
			data-card-modal
		>
			{#if loading}
				<CardLoading />
			{:else if !todo}
				<Card class="p-12 text-center">
					<CircleAlert class="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
					<h2 class="mb-2 text-xl font-semibold">{$t('card.card_not_found')}</h2>
					<p class="mb-4 text-muted-foreground">{$t('card.card_not_found_description')}</p>
					<Button onclick={closeModal}>{$t('card.go_back_to_board')}</Button>
				</Card>
			{:else if canEdit}
				<CardDetailView bind:this={cardDetailView} {todo} {lang} onClose={closeModal} />
			{:else}
				<CardReadOnlyView {todo} {lang} onClose={closeModal} />
			{/if}
		</div>
	</div>
</div>
