<!-- @file src/routes/[lang]/[username]/[board]/+page.svelte -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { todoFilteringStore } from '$lib/stores/todoFiltering.svelte';
	import { t } from '$lib/i18n';
	import { actionState } from '$lib/stores/states.svelte';
	import { listsStore } from '$lib/stores/listsBoards.svelte.js';
	import { userStore } from '$lib/stores/user.svelte';
	import { invitationsStore } from '$lib/stores/invitations.svelte';
	import { getEffectiveLocale } from '$lib/constants/locale';
	import { getBoardCustomization } from '$lib/constants/boardCustomization';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Plus, X, Settings, Funnel, ArrowRight, Github, Bell, ListOrdered } from 'lucide-svelte';
	import TodoKanban from '$lib/components/todo/TodoKanban.svelte';
	import BoardManagement from '$lib/components/listBoard/BoardManagement.svelte';
	import ListManagement from '$lib/components/listBoard/ListManagement.svelte';
	import TodoFiltersSidebar from '$lib/components/todo/TodoFiltersSidebar.svelte';
	import ImportIssuesDialog from '$lib/components/github/ImportIssuesDialog.svelte';
	import NotesButton from '$lib/components/notes/NotesButton.svelte';
	import BoardActivityButton from '$lib/components/activity/BoardActivityButton.svelte';
	import { pollNow, watchPoll, type PollResult } from '$lib/api/poll';

	let { data } = $props();

	// Dialogs that never render on the server. The browser starts loading them at once;
	// the server skips them, so a fresh Worker isolate doesn't evaluate the whole editor
	// (CardModal) and date-fns (activity) on its first board render (#236).
	const cardModal = browser ? import('./CardModal.svelte') : null;
	const notesView = browser ? import('$lib/components/notes/NotesView.svelte') : null;
	const activityView = browser ? import('$lib/components/activity/BoardActivityView.svelte') : null;

	const openCardId = $derived(page.url.searchParams.get('card'));
	let newTodoTitle: string = $state('');
	let boardNotFound: boolean = $state(false);
	let loading: boolean = $state(false);
	let showImportDialog: boolean = $state(false);
	let skipGithubIssue: boolean = $state(false);
	let showNotesDialog: boolean = $state(false);
	let showActivityDialog: boolean = $state(false);

	const username: string = $derived(page.params.username || '');
	const boardAlias: string = $derived(page.params.board || '');
	const lang: string = $derived(getEffectiveLocale(page.params.lang, userStore.user?.locale));
	const boardCustom = $derived(getBoardCustomization(listsStore.selectedBoard));

	// True when the selected board has changed but todos haven't loaded for it yet.
	// This prevents old board content from flashing before the spinner appears.
	const isSwitchingBoards = $derived(
		todosStore.initialized &&
			listsStore.selectedBoard !== null &&
			todosStore.currentBoardId !== listsStore.selectedBoard?.id
	);
	const isNotMember: boolean = $derived.by(() => {
		const board = listsStore.selectedBoard;
		const currentUser = userStore.user;

		if (!board || !currentUser) return false;

		const isMember = board.board_members?.some((m: any) => m.user_id === currentUser.id);
		const isOwner = board.user?.id === currentUser.id;

		return !isMember && !isOwner;
	});

	const hasPendingInvitation: boolean = $derived.by(() => {
		const board = listsStore.selectedBoard;
		if (!isNotMember || !board) return false;
		return invitationsStore.myInvitations.some((inv: any) => inv.board_id === board.id);
	});

	// Function to load board and its todos
	async function loadBoardData(alias: string) {
		loading = true;

		if (data?.session) {
			// Ensure boards are loaded
			if (listsStore.boards.length === 0) {
				await listsStore.loadBoards();
			}

			// The switcher list is scoped to boards the user owns / is a member of /
			// is invited to. A public board opened by direct URL won't be in that
			// list, so fetch it by alias as a fallback (still permission-checked).
			let board = listsStore.boards.find((b: any) => b.alias === alias);
			if (!board) {
				board = (await listsStore.loadBoardByAlias(alias)) ?? undefined;
			}

			if (board) {
				// Set selected board if different
				if (listsStore.selectedBoard?.id !== board.id) {
					listsStore.setSelectedBoard(board);
				}

				// The layout hydrates userStore asynchronously; without waiting, an
				// undefined id made every board look "not a member" and its todos were
				// never loaded, leaving an empty board until refresh (#206).
				const currentUserId =
					(userStore.user ?? (await userStore.whenReady()))?.id ?? data.session.user?.id;
				const isMember = board.board_members?.some((m: any) => m.user_id === currentUserId);
				const isOwner = board.user?.id === currentUserId;
				const notMember = !isMember && !isOwner;

				// Check if we need to load todos (first load or board changed)
				const needsToLoadTodos =
					!notMember && (!todosStore.initialized || todosStore.currentBoardId !== board.id);

				if (needsToLoadTodos) {
					// Load initial todos (top 50 with minimal data)
					await todosStore.loadTodosInitial(board.id);

					// Load remaining todos in the background (non-blocking)
					setTimeout(() => {
						todosStore.loadTodosRemaining(board.id);
					}, 100);
				}

				boardNotFound = false;
			} else {
				boardNotFound = true;
			}

			loading = false;
		}
	}

	// Changes made by other users/tabs/devices show up without a manual refresh: the
	// shared poll (every 30 s, and when the tab becomes visible) returns a fingerprint
	// of the board, and only a changed one refetches cards, lists and boards (#227).
	let latestPoll: PollResult | null = null;
	async function refreshBoardInBackground(result: PollResult) {
		const { boardId, board } = result;
		latestPoll = result;
		// The push for this tab's own save can beat the save's answer, which tells that the
		// change is only that (#291). A newer poll meanwhile takes over.
		await todosStore.writesSettled();
		if (latestPoll !== result) return;
		if (!board || !boardId || boardId !== listsStore.selectedBoard?.id) return;
		// Not mid-drag: the drag's end polls again (TodoKanban).
		if (actionState.isDragging()) return;
		if (await todosStore.refreshBoardTodosIfChanged(boardId, board)) {
			await Promise.all([listsStore.loadLists(), listsStore.loadBoards()]);
		}
	}

	onMount(() => {
		// Load initial board
		loadBoardData(boardAlias).catch((e) => console.error('[BoardPage] initial load error:', e));

		const stopPolling = watchPoll({
			boardId: () => (data?.session ? listsStore.selectedBoard?.id : null),
			onResult: (result) =>
				refreshBoardInBackground(result).catch((e) =>
					console.error('[BoardPage] poll refresh error:', e)
				)
		});

		// Back online: retry a load that failed while offline, else just refresh.
		// Waking from sleep fires visibilitychange before the network is back (#206).
		const handleOnline = () => {
			const retry =
				boardNotFound || listsStore.boards.length === 0 || !listsStore.selectedBoard
					? loadBoardData(boardAlias)
					: pollNow();
			retry.catch((e) => console.error('[BoardPage] online refresh error:', e));
		};
		window.addEventListener('online', handleOnline);

		return () => {
			stopPolling();
			window.removeEventListener('online', handleOnline);
		};
	});

	// React to board alias changes (when switching boards)
	$effect(() => {
		// Only load if we have a session and boards are already loaded (not first mount)
		if (data?.session && listsStore.boards.length > 0) {
			loadBoardData(boardAlias).catch((e) => console.error('[BoardPage] loadBoardData error:', e));
		}
	});

	$effect(() => {
		// untrack: loadMyInvitations reads the store's `loading`, which would re-run this
		// effect after every attempt and loop on a failing call.
		if (isNotMember) {
			untrack(() =>
				invitationsStore
					.loadMyInvitations()
					.catch((e) => console.error('[BoardPage] loadMyInvitations error:', e))
			);
		}
	});

	// Opening a card ends the search that found it (#288)
	$effect(() => {
		if (!openCardId) return;
		untrack(() => {
			if (!todoFilteringStore.filters.search) return;
			todoFilteringStore.clearAllFilters();
			actionState.showFilters = false;
		});
	});

	async function handleAddTodo() {
		if (!newTodoTitle.trim()) return;

		let listId: string | undefined;

		if (listsStore.selectedBoard) {
			const boardLists = listsStore.lists.filter(
				(l: any) => l.board_id === listsStore.selectedBoard?.id
			);

			if (boardLists.length > 0) {
				listId = boardLists.sort(
					(a: any, b: any) => (a.sort_order || 999) - (b.sort_order || 999)
				)[0].id;
			}
		}

		const createGithubIssue = !!(listsStore.selectedBoard?.github && !skipGithubIssue);

		const result = await todosStore.addTodo(
			newTodoTitle.trim(),
			undefined,
			listId,
			true,
			createGithubIssue
		);
		if (result.success) {
			newTodoTitle = '';
			skipGithubIssue = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			handleAddTodo();
		}
	}

	function handleImportComplete() {
		todosStore.loadTodos();
	}

	function handleGlobalKeydown(event: KeyboardEvent) {
		// Ctrl/Cmd+F opens the filters sidebar with the search focused (replaces browser find)
		if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
			event.preventDefault();
			actionState.showFilters = true;
			actionState.focusFilterSearch = true;
			return;
		}

		// Esc closes the filters sidebar, also while typing in its search box.
		// Skipped when a card modal is open (it handles Esc itself) or a menu already consumed it.
		if (
			event.key === 'Escape' &&
			actionState.showFilters &&
			!openCardId &&
			!event.defaultPrevented
		) {
			actionState.showFilters = false;
			return;
		}

		// Only handle if not typing in an input field
		const target = event.target as HTMLElement;
		const isInputField =
			target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

		if (isInputField) return;

		// Toggle filters sidebar with 'F' key
		if ((event.key === 'f' || event.key === 'F') && !event.ctrlKey && !event.metaKey) {
			event.preventDefault();
			actionState.showFilters = !actionState.showFilters;
		}
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<svelte:head>
	<title
		>{openCardId
			? todosStore.todos.find((t) => t.alias === openCardId)?.title +
				' @ ' +
				listsStore.selectedBoard?.name
			: listsStore.selectedBoard?.name} | ToDzz</title
	>
	{#if data.ogData}
		<!-- Open Graph meta tags -->
		<meta property="og:title" content={data.ogData.title} />
		<meta property="og:description" content={data.ogData.description} />
		<meta property="og:url" content={data.ogData.url} />
		<meta property="og:type" content="website" />
		{#if data.ogData.image}
			<!-- Use uploaded image if available -->
			<meta property="og:image" content={data.ogData.image} />
		{:else}
			<!-- Use fallback OG image -->
			<meta
				property="og:image"
				content={`${data.ogData.url.split('?')[0]}/og-image.png?${new URLSearchParams({
					type: openCardId ? 'card' : 'board',
					username,
					boardAlias,
					...(openCardId && { cardAlias: openCardId }),
					lang
				}).toString()}`}
			/>
		{/if}
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<!-- Twitter Card meta tags -->
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={data.ogData.title} />
		<meta name="twitter:description" content={data.ogData.description} />
		{#if data.ogData.image}
			<meta name="twitter:image" content={data.ogData.image} />
		{:else}
			<meta
				name="twitter:image"
				content={`${data.ogData.url.split('?')[0]}/og-image.png?${new URLSearchParams({
					type: openCardId ? 'card' : 'board',
					username,
					boardAlias,
					...(openCardId && { cardAlias: openCardId }),
					lang
				}).toString()}`}
			/>
		{/if}
	{/if}
</svelte:head>

{#if !data.session}
	<!-- Bot view - show minimal content, OG tags are already rendered above -->
	<div class="py-12 text-center">
		<h1 class="mb-4 text-2xl font-bold">ToDzz</h1>
		<p class="text-muted-foreground">Sign in to view this board</p>
	</div>
{:else if loading || isSwitchingBoards}
	<div class="flex items-center justify-center py-12">
		<div
			class="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
		></div>
		<span class="ml-3 text-muted-foreground">Loading board...</span>
	</div>
{:else if boardNotFound}
	<div class="py-12 text-center">
		<h1 class="mb-4 text-2xl font-bold text-muted-foreground">Board not found</h1>
		<p class="mb-4 text-muted-foreground">
			The board "{boardAlias}" by user "{username}" could not be found.
		</p>
		<Button onclick={() => goto(`/${lang}`)}>Go back to boards</Button>
	</div>
{:else if isNotMember}
	<div class="py-12 text-center">
		<Card class="mx-auto max-w-md">
			<CardHeader>
				<div
					class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"
				>
					<Bell class="h-6 w-6 text-primary" />
				</div>
				<CardTitle>{$t('common.invited')}</CardTitle>
				<CardDescription>
					{$t('common.invited_you')} "{listsStore.selectedBoard?.name}"
				</CardDescription>
			</CardHeader>
			<CardContent class="space-y-4">
				{#if hasPendingInvitation}
					<p class="text-sm text-muted-foreground">
						<Bell class="inline h-4 w-4" />
						{$t('common.to_view')}
					</p>
				{:else}
					<p class="text-sm text-muted-foreground">
						{$t('common.no_board_or_permissions')}
					</p>
					<Button onclick={() => goto(`/${lang}`)} class="w-full">{$t('common.try_this')}</Button>
				{/if}
			</CardContent>
		</Card>
	</div>
{:else}
	<!-- -mx-4 cancels the parent <main>'s px-4 so a board background fills edge-to-edge;
	     px-4 here restores a consistent gutter for the header and columns. -->
	<div
		class="relative -mx-4 min-h-screen px-4"
		data-board-container
		style={boardCustom.backgroundStyle ? `background: ${boardCustom.backgroundStyle};` : ''}
	>
		<div class="py-6">
			<div class="mb-6 flex items-center justify-between">
				<h1 class="hidden items-center gap-2 text-3xl font-bold tracking-tight md:flex">
					{#if boardCustom.icon}
						<span aria-hidden="true">{boardCustom.icon}</span>
					{/if}
					<span style={boardCustom.color ? `color: ${boardCustom.color};` : ''}
						>{listsStore.selectedBoard?.name}</span
					>
				</h1>
				<div class="flex items-center gap-4">
					<Button
						variant="outline"
						size="sm"
						href={resolve(`/${lang}/backlog`)}
						title={$t('backlog.title')}
					>
						<ListOrdered class="mr-2 h-4 w-4" />
						<span class="hidden md:block">{$t('backlog.short')}</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						onclick={() => (actionState.edit = 'showListManagement')}
					>
						<Settings class="mr-2 h-4 w-4" />
						<span class="hidden md:block">Lists</span>
					</Button>
					<Button
						variant={actionState.showFilters ? 'default' : 'outline'}
						size="sm"
						onclick={() => (actionState.showFilters = !actionState.showFilters)}
					>
						<Funnel class="mr-2 h-4 w-4" />
						<span class="hidden md:block">Filter</span>
					</Button>
					<NotesButton onclick={() => (showNotesDialog = true)} />
					<BoardActivityButton onclick={() => (showActivityDialog = true)} />
				</div>
			</div>

			{#if todosStore.error}
				<Card class="mx-4 mb-6 border-destructive/50 bg-destructive/5">
					<CardContent class="flex items-center justify-between pt-6">
						<p class="text-destructive">{todosStore.error}</p>
						<Button
							onclick={() => todosStore.clearError()}
							variant="ghost"
							size="sm"
							class="h-8 w-8 p-0"
						>
							<X class="h-4 w-4" />
						</Button>
					</CardContent>
				</Card>
			{/if}
		</div>

		<div class="transition-all duration-300 {actionState.showFilters ? 'pr-80' : ''}">
			{#if todosStore.loading}
				<div class="flex items-center justify-center py-12">
					<div
						class="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
					></div>
					<span class="ml-3 text-muted-foreground">{$t('todo.loading_todos')}</span>
				</div>
			{:else if !todosStore.initialized}
				<div class="py-12 text-center text-muted-foreground">
					<Button onclick={() => todosStore.loadTodos()} variant="outline"
						>{$t('todo.load_todos')}</Button
					>
				</div>
			{:else}
				<TodoKanban />
			{/if}

			{#if listsStore.selectedBoard?.github && listsStore.canEditSelectedBoard}
				<Button
					variant="outline"
					size="sm"
					onclick={() => (showImportDialog = true)}
					title="Import GitHub Issues"
				>
					<Github class="mr-2 h-4 w-4" />
					<span class="hidden md:block">Import</span>
				</Button>
			{/if}
			{#if !todosStore.loading}
				<Button
					onclick={() => goto(`/${lang}/${username}/${boardAlias}/mobile-add`)}
					variant="link"
					class="mt-4"
				>
					{$t('board.mobile_add')}<ArrowRight />
				</Button>
			{/if}
		</div>

		{#if actionState.showFilters}
			<TodoFiltersSidebar />
		{/if}
	</div>

	<BoardManagement />
	<ListManagement />

	{#if listsStore.selectedBoard?.github && showImportDialog}
		<ImportIssuesDialog
			bind:open={showImportDialog}
			boardId={listsStore.selectedBoard.id}
			boardName={listsStore.selectedBoard.name}
			lists={listsStore.lists.filter((l: any) => l.board_id === listsStore.selectedBoard?.id)}
			onImportComplete={handleImportComplete}
		/>
	{/if}

	{#if openCardId && cardModal}
		{#await cardModal then { default: CardModal }}
			<CardModal
				cardAlias={openCardId}
				{lang}
				onClose={() => goto(`/${lang}/${username}/${boardAlias}`)}
			/>
		{/await}
	{/if}

	{#if showNotesDialog && listsStore.selectedBoard && notesView}
		{#await notesView then { default: NotesView }}
			<NotesView bind:open={showNotesDialog} boardId={listsStore.selectedBoard.id} />
		{/await}
	{/if}

	{#if showActivityDialog && listsStore.selectedBoard && activityView}
		{#await activityView then { default: BoardActivityView }}
			<BoardActivityView
				bind:open={showActivityDialog}
				boardId={listsStore.selectedBoard.id}
				boardName={listsStore.selectedBoard.name}
			/>
		{/await}
	{/if}
{/if}
