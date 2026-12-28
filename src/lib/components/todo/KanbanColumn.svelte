<!-- @file src/lib/components/todo/KanbanColumn.svelte -->
<script lang="ts">
	import { t } from '$lib/i18n';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { listsStore } from '$lib/stores/listsBoards.svelte';
	import { displayMessage } from '$lib/stores/errorSuccess.svelte';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Trash2, Plus, Ellipsis, SquarePen } from 'lucide-svelte';
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuSeparator,
		DropdownMenuTrigger
	} from '$lib/components/ui/dropdown-menu';
	import TodoItem from './TodoItem.svelte';
	import QuickAddInput from './QuickAddInput.svelte';
	import { githubOnly } from '$lib/utils/forge';
	import type { KanbanColumnProps } from '$lib/types/todo';

	let {
		list,
		todos,
		draggedTodo,
		dropTarget,
		canComplete = true,
		onDragStart,
		onDragEnd,
		onMoveCard,
		onDelete
	}: KanbanColumnProps = $props();

	let isEditing = $state(false);
	// Synced from `list.name` by the effect below.
	let editName = $state('');
	let newTaskTitleTop = $state('');
	let newTaskTitleBottom = $state('');
	let showQuickAdd = $state(false);

	$effect(() => {
		editName = list.name;
	});

	async function handleDeleteList() {
		const taskCount = todos.length;
		const confirmMessage =
			taskCount > 0 ? $t('todo.delete_list_confirm') : $t('todo.delete_list_confirm_empty');

		if (confirm(confirmMessage)) {
			const result = await listsStore.deleteList(list.id);
			if (!result.success) {
				displayMessage(result.message);
			}
		}
	}

	async function handleRenameList() {
		if (!editName.trim() || editName === list.name) {
			isEditing = false;
			editName = list.name;
			return;
		}

		const result = await listsStore.updateList(list.id, { name: editName.trim() });
		if (result.success) {
			displayMessage($t('todo.list_renamed'), 1500, true);
			isEditing = false;
		} else {
			displayMessage(result.message);
			editName = list.name;
			isEditing = false;
		}
	}

	async function handleQuickAddTask(
		title: string,
		addToTop: boolean = true,
		skipGithub: boolean = false
	) {
		if (!title.trim()) return;

		const listIdForTask = list.id === 'inbox' ? undefined : list.id;
		const boardGithub = githubOnly(list.board?.github);
		const createGithubIssue = !!(boardGithub && !skipGithub);

		// Close form and clear input immediately — the store inserts optimistically
		if (addToTop) {
			newTaskTitleTop = '';
			showQuickAdd = false;
		} else {
			newTaskTitleBottom = '';
		}

		const result = await todosStore.addTodo(
			title.trim(),
			undefined,
			listIdForTask,
			addToTop,
			createGithubIssue
		);

		if (result.success) {
			displayMessage($t('todo.task_added'), 1500, true);
		} else {
			// Restore form so user can retry
			if (addToTop) {
				newTaskTitleTop = title;
				showQuickAdd = true;
			} else {
				newTaskTitleBottom = title;
			}
			displayMessage(result.message);
		}
	}

	const canEdit = $derived(listsStore.canEditSelectedBoard);
	// An agent starts on a card here at once, so it is written on another list first (#285).
	const isAgentList = $derived(listsStore.isAgentList(list));
	const canAdd = $derived(canEdit && !isAgentList);

	function startEdit() {
		isEditing = true;
		editName = list.name;
	}

	function cancelEdit() {
		isEditing = false;
		editName = list.name;
	}

	function handleEditKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			handleRenameList();
		} else if (event.key === 'Escape') {
			cancelEdit();
		}
	}
</script>

<div>
	<Card data-list-id={list.id} class="h-fit transition-all duration-200">
		<CardHeader class="pb-2">
			<div class="flex items-center justify-between">
				<div class="min-w-0 flex-1">
					{#if isEditing && canEdit}
						<Input
							bind:value={editName}
							class="h-auto border-none bg-transparent px-0 text-sm font-semibold focus-visible:ring-0 focus-visible:ring-offset-0"
							onkeydown={handleEditKeydown}
							onblur={handleRenameList}
						/>
					{:else}
						<CardTitle class="truncate text-sm">{list.name}</CardTitle>
					{/if}
				</div>

				<div class="flex items-center gap-1">
					{#if canAdd && todos.length > 0 && list.id !== 'inbox'}
						<Button
							variant="ghost"
							size="sm"
							class="h-6 w-6 p-0 opacity-60 transition-opacity hover:opacity-100"
							onclick={() => (showQuickAdd = !showQuickAdd)}
						>
							<Plus class="h-3 w-3" />
						</Button>
					{/if}

					{#if canEdit}
						<DropdownMenu>
							<DropdownMenuTrigger>
								{#snippet child({ props })}
									<Button
										{...props}
										variant="ghost"
										size="sm"
										class="h-6 w-6 p-0 opacity-0 transition-opacity group-hover:opacity-100"
									>
										<Ellipsis class="h-3 w-3" />
									</Button>
								{/snippet}
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" class="w-48">
								<DropdownMenuItem onclick={startEdit}>
									<SquarePen class="mr-2 h-3 w-3" />
									{$t('todo.rename_list')}
								</DropdownMenuItem>
								{#if canAdd}
									<DropdownMenuItem onclick={() => (showQuickAdd = !showQuickAdd)}>
										<Plus class="mr-2 h-3 w-3" />
										{$t('todo.add_task')}
									</DropdownMenuItem>
								{/if}
								<DropdownMenuSeparator />
								<DropdownMenuItem
									onclick={handleDeleteList}
									class="text-red-600 focus:text-red-600"
								>
									<Trash2 class="mr-2 h-3 w-3" />
									{$t('todo.delete_list')}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					{/if}
				</div>
			</div>

			<CardDescription class="text-xs">
				{todos.length}
				{todos.length === 1 ? $t('todo.task') : $t('todo.tasks')}
			</CardDescription>
		</CardHeader>
		<CardContent class="group min-h-24 space-y-2 pb-3">
			<div class="min-h-[180px]">
				{#if showQuickAdd && canAdd}
					<div class="mt-2">
						<QuickAddInput
							bind:value={newTaskTitleTop}
							autofocus={true}
							id={`quickadd-${list.id}`}
							showGithubCheckbox={!!list.board?.github}
							onSubmit={(val: string, skipGithub: boolean) => {
								if (val) {
									handleQuickAddTask(val, true, skipGithub);
								}
							}}
							onCancel={() => {
								showQuickAdd = false;
								newTaskTitleTop = '';
							}}
						/>
					</div>
				{/if}

				{#if todos.length > 0}
					{#each todos as todo, idx (todo.id)}
						{@const isDropTargetInThisList = dropTarget?.listId === list.id}
						{@const sourceListId = draggedTodo?.list?.id || 'inbox'}
						{@const isSameList = isDropTargetInThisList && sourceListId === list.id}
						{@const isDraggedCard = draggedTodo?.id === todo.id}
						{@const targetIndex = dropTarget?.index ?? -1}

						{@const filteredIndex =
							isSameList && draggedTodo
								? todos.filter((t) => t.id !== draggedTodo.id).findIndex((t) => t.id === todo.id)
								: idx}

						{@const isTargetedDirectlyAbove =
							isDropTargetInThisList &&
							targetIndex === filteredIndex &&
							dropTarget?.position === 'above'}

						{@const isTargetedBelowPrevious =
							isDropTargetInThisList &&
							targetIndex === filteredIndex - 1 &&
							dropTarget?.position === 'below'}

						{@const showAbove = isTargetedDirectlyAbove || isTargetedBelowPrevious}

						<TodoItem
							{todo}
							{draggedTodo}
							isDragging={isDraggedCard}
							showDropAbove={showAbove}
							listId={list.id}
							{canComplete}
							{onDragStart}
							{onDragEnd}
							{onMoveCard}
							{onDelete}
						/>
					{/each}

					{#if dropTarget?.listId === list.id}
						{@const sourceListId = draggedTodo?.list?.id || 'inbox'}
						{@const isSameList = sourceListId === list.id}
						{@const filteredLength =
							isSameList && draggedTodo
								? todos.filter((t) => t.id !== draggedTodo.id).length
								: todos.length}

						{@const isTargetingBelowLastItem =
							dropTarget.index === filteredLength - 1 && dropTarget.position === 'below'}
						{@const isTargetingEmptyListSpace = dropTarget.index >= filteredLength}

						{#if isTargetingBelowLastItem || isTargetingEmptyListSpace}
							<div
								class="h-1 w-full rounded-full bg-primary/80 opacity-80 shadow-md shadow-primary/20 transition-all duration-200"
							></div>
						{/if}
					{/if}

					{#if canAdd}
						<div class="mt-3"></div>

						<QuickAddInput
							bind:value={newTaskTitleBottom}
							autofocus={false}
							id={`quickaddBottom-${list.id}`}
							onSubmit={(val: string) => {
								if (val) {
									handleQuickAddTask(val, false);
								}
							}}
							onCancel={() => {
								showQuickAdd = false;
								newTaskTitleBottom = '';
							}}
						/>
					{/if}
				{:else if !showQuickAdd || !canAdd}
					{@const isEmptyDropTarget = dropTarget?.listId === list.id}
					<div
						class="rounded-md py-8 text-center text-xs text-muted-foreground transition-colors {isEmptyDropTarget
							? 'bg-primary/5 ring-2 ring-primary/40'
							: ''}"
					>
						<div class="mb-2">{$t('todo.drop_tasks_here')}</div>
						{#if canAdd && list.id !== 'inbox'}
							<Button
								size="sm"
								variant="ghost"
								class="h-auto p-1 text-xs opacity-0 transition-opacity group-hover:opacity-100"
								onclick={() => (showQuickAdd = true)}
							>
								<Plus class="mr-1 h-3 w-3" />
								{$t('todo.add_task')}
							</Button>
						{/if}
					</div>
				{/if}

				{#if canEdit && isAgentList}
					<p class="mt-3 text-center text-xs text-muted-foreground">
						{$t('todo.agent_list_no_add')}
					</p>
				{/if}
			</div>
		</CardContent>
	</Card>
</div>
