<!-- @file src/lib/components/todo/CardDetailView.svelte -->
<script lang="ts">
	import { onMount, onDestroy, untrack } from 'svelte';
	import { get } from 'svelte/store';
	import { t } from '$lib/i18n';
	import { z } from 'zod';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { listsStore } from '$lib/stores/listsBoards.svelte';
	import { userStore } from '$lib/stores/user.svelte';
	import { displayMessage } from '$lib/stores/errorSuccess.svelte';
	import { todoEditSchema, getPriorityColor, getPriorityLabel } from '$lib/utils/cardHelpers';
	import { machinesFor, pinnedMachine } from '$lib/utils/agentMachine';
	import { formatLocaleDate } from '$lib/utils/dateTime.svelte';
	import { parseDate } from '@internationalized/date';
	import { cn } from '$lib/utils';
	import { Card, CardContent, CardHeader } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Badge } from '$lib/components/ui/badge';
	import { Label } from '$lib/components/ui/label';
	import { Calendar as CalendarPrimitive } from '$lib/components/ui/calendar';
	import { Popover, PopoverContent, PopoverTrigger } from '$lib/components/ui/popover';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { X, Calendar as CalendarIcon, Tag, Clock, ExternalLink } from 'lucide-svelte';
	import RichTextEditor from '$lib/components/editor/RichTextEditor.svelte';
	import { getEditorMarkdown } from '$lib/utils/markdown';
	import VoiceInput from '$lib/components/todo/VoiceInput.svelte';
	import AITaskButton from '$lib/components/todo/AITaskButton.svelte';
	import CardLabelManager from '$lib/components/todo/CardLabelManager.svelte';
	import CardAssignee from '$lib/components/todo/CardAssignee.svelte';
	import CardSubscribers from '$lib/components/todo/CardSubscribers.svelte';
	import MoveToAgentList from '$lib/components/todo/MoveToAgentList.svelte';
	import CardImageManager from '$lib/components/card/CardImageManager.svelte';
	import CardComments from '$lib/components/card/CardComments.svelte';
	import CardHourTracking from '$lib/components/todo/CardHourTracking.svelte';
	import type { Readable } from 'svelte/store';
	import type { Editor } from 'svelte-tiptap';
	import type { DateValue } from '@internationalized/date';
	import { fileUrl } from '$lib/utils/forge';
	import type {
		CardDetailViewProps,
		Priority,
		AgentModel,
		AgentEffort,
		AgentMachine,
		AgentSessions
	} from '$lib/types/todo';

	let { todo, lang, onClose }: CardDetailViewProps = $props();

	let addToGoogleCalendar = $state(false);
	const user = $derived(userStore.user);
	const hasCalendarConnected = $derived(!!user?.settings?.tokens?.google_calendar?.encrypted);
	function githubFileUrl(github: string | null | undefined, filePath: string | null | undefined) {
		if (!filePath || !github) return null;
		try {
			const gh = typeof github === 'string' ? JSON.parse(github) : github;
			return fileUrl(gh?.full_name ?? `${gh?.owner}/${gh?.repo}`, filePath);
		} catch {
			return null;
		}
	}

	const board = $derived(listsStore.boardById(todo.list?.board?.id));
	const taskFileUrl = $derived(githubFileUrl(board?.github, todo.task_file_path));
	// The edit form is seeded once from the card; later store refreshes of `todo`
	// must not clobber in-progress edits.
	const initial = untrack(() => todo);
	// A pinned user's cards always run on their own machine; see agentMachine.ts.
	const pinned = $derived(pinnedMachine(user?.email));
	let dueDateTime = $state<Date | null>(initial.due_on ? new Date(initial.due_on) : null);

	let editData = $state({
		title: initial.title,
		due_on: initial.due_on || null,
		has_time: initial.has_time ?? false,
		priority: (initial.priority as Priority | null) ?? null,
		min_hours: initial.min_hours ?? null,
		max_hours: initial.max_hours ?? null,
		actual_hours: initial.actual_hours ?? null,
		comment_hours: initial.comment_hours || '',
		agent_model: (initial.agent_model as AgentModel | null) ?? null,
		agent_effort: (initial.agent_effort as AgentEffort | null) ?? null,
		agent_machine: untrack(() => pinned) ?? (initial.agent_machine as AgentMachine | null) ?? null,
		agent_plan_first: initial.agent_plan_first ?? false,
		agent_sessions: (initial.agent_sessions as AgentSessions | null) ?? null
	});

	let selectedDate = $state<DateValue | undefined>(
		dueDateTime ? parseDate(dueDateTime.toISOString().split('T')[0]) : undefined
	);

	let dueTime = $state<string>(
		dueDateTime
			? `${String(dueDateTime.getHours()).padStart(2, '0')}:${String(dueDateTime.getMinutes()).padStart(2, '0')}`
			: '09:00'
	);

	let includeTime = $state(initial.has_time ?? false);
	let datePickerOpen = $state(false);
	let validationErrors = $state<Record<string, string>>({});
	let isSubmitting = $state(false);
	let isMoving = $state(false);
	let editor: Readable<Editor> | null = $state(null);

	let hasUnsavedChanges = $state(false);
	let fieldsInitialized = $state(false);
	let lastFieldSnapshot = '';
	let autoSaveTimeout: ReturnType<typeof setTimeout> | null = null;
	let editorAutoSaveAttached = false;
	let editorUnsubscribe: (() => void) | null = null;

	function fieldSnapshot() {
		return JSON.stringify({
			title: editData.title,
			due_on: editData.due_on,
			has_time: editData.has_time,
			priority: editData.priority,
			min_hours: editData.min_hours,
			max_hours: editData.max_hours,
			actual_hours: editData.actual_hours,
			comment_hours: editData.comment_hours,
			agent_model: editData.agent_model,
			agent_effort: editData.agent_effort,
			agent_machine: editData.agent_machine,
			agent_plan_first: editData.agent_plan_first,
			agent_sessions: editData.agent_sessions
		});
	}

	function markDirtyAndScheduleAutoSave(delay = 1500) {
		hasUnsavedChanges = true;
		if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
		autoSaveTimeout = setTimeout(() => {
			saveTodo({ isAuto: true });
		}, delay);
	}

	// Wait a tick so the due-date derivation effect below settles before we
	// start comparing snapshots, otherwise its initial write looks like a
	// user edit and triggers a spurious auto-save right after opening the card.
	onMount(() => {
		const timeout = setTimeout(() => {
			lastFieldSnapshot = fieldSnapshot();
			fieldsInitialized = true;
		}, 0);
		return () => clearTimeout(timeout);
	});

	$effect(() => {
		const snapshot = fieldSnapshot();
		if (!fieldsInitialized) return;
		if (snapshot !== lastFieldSnapshot) {
			lastFieldSnapshot = snapshot;
			markDirtyAndScheduleAutoSave();
		}
	});

	$effect(() => {
		if (!editor || editorAutoSaveAttached) return;
		editorAutoSaveAttached = true;
		editorUnsubscribe = editor.subscribe((editorInstance) => {
			if (!editorInstance) return;
			editorInstance.off('update', handleEditorAutoSaveUpdate);
			editorInstance.on('update', handleEditorAutoSaveUpdate);
		});
	});

	function handleEditorAutoSaveUpdate() {
		markDirtyAndScheduleAutoSave();
	}

	onDestroy(() => {
		if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
		if (editorUnsubscribe) editorUnsubscribe();
	});

	// Update editData.due_on and has_time when date or time changes
	$effect(() => {
		if (selectedDate) {
			let dateStr = `${selectedDate.year}-${String(selectedDate.month).padStart(2, '0')}-${String(selectedDate.day).padStart(2, '0')}`;

			if (includeTime && dueTime) {
				// Create date in local timezone and convert to ISO string
				const [hours, minutes] = dueTime.split(':').map(Number);
				const localDate = new Date(
					selectedDate.year,
					selectedDate.month - 1,
					selectedDate.day,
					hours,
					minutes
				);
				editData.due_on = localDate.toISOString();
				editData.has_time = true;
			} else {
				// Just date, set to start of day in local timezone
				const localDate = new Date(
					selectedDate.year,
					selectedDate.month - 1,
					selectedDate.day,
					0,
					0,
					0
				);
				editData.due_on = localDate.toISOString();
				editData.has_time = false;
			}
		} else {
			editData.due_on = null;
			editData.has_time = false;
		}
	});

	/** Save, put the card last on `list` and close: one write, so the task file the runner
	 * gets holds these edits. An auto-save in flight is waited out, not a lost click. */
	async function moveTo(list: { id: string; name: string }) {
		isMoving = true;
		while (isSubmitting) await new Promise((resolve) => setTimeout(resolve, 50));
		await saveTodo({ list });
		isMoving = false;
	}

	async function saveTodo(options: { isAuto?: boolean; list?: { id: string; name: string } } = {}) {
		const { isAuto = false, list } = options;

		if (isSubmitting) {
			// Another save is already in flight; retry shortly instead of dropping the change.
			if (isAuto) markDirtyAndScheduleAutoSave(300);
			return;
		}

		if (!todo || !editor) {
			console.warn('CardDetailView: saveTodo() aborted due to guard conditions.');
			return;
		}

		if (autoSaveTimeout) {
			clearTimeout(autoSaveTimeout);
			autoSaveTimeout = null;
		}

		try {
			const content = getEditorMarkdown(get(editor));

			const validatedData = todoEditSchema.parse({
				...editData,
				content
			});

			validationErrors = {};
			isSubmitting = true;

			const result = await todosStore.updateTodo(todo.id, {
				title: validatedData.title,
				content: validatedData.content || null,
				due_on: validatedData.due_on || null,
				has_time: validatedData.has_time ?? false,
				priority: validatedData.priority || null,
				min_hours: validatedData.min_hours,
				max_hours: validatedData.max_hours,
				actual_hours: validatedData.actual_hours,
				comment_hours: validatedData.comment_hours,
				agent_model: validatedData.agent_model || null,
				agent_effort: validatedData.agent_effort || null,
				agent_machine: validatedData.agent_machine || null,
				agent_plan_first: validatedData.agent_plan_first ?? false,
				agent_sessions: validatedData.agent_sessions || null,
				...(list && { list_id: list.id, sort_order: lastOn(list.id) })
			});

			if (!result.success) {
				displayMessage(result.message || $t('card.update_failed'));
				console.error('CardDetailView: Store update failed.', result.message);
				return;
			}

			hasUnsavedChanges = false;

			// Non-blocking plan pass for long voice content (explicit saves only). Not on a move:
			// it would rewrite the task under the agent that has just picked it up.
			const savedContent = validatedData.content || '';
			if (!isAuto && !list && savedContent && !savedContent.includes('<!-- planned -->')) {
				const plainLen = savedContent
					.replace(/<[^>]*>/g, ' ')
					.replace(/\s+/g, ' ')
					.trim().length;
				if (plainLen >= 300) {
					runPlanPass(todo.id, savedContent, validatedData.title || '');
				}
			}

			// Add to GCalendar if checkbox & cal. connected (explicit saves only, to avoid
			// creating duplicate events every time an auto-save fires)
			if (
				!isAuto &&
				result.success &&
				addToGoogleCalendar &&
				hasCalendarConnected &&
				user?.id &&
				validatedData.due_on
			) {
				try {
					const response = await fetch('/api/calendar-event', {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json'
						},
						body: JSON.stringify({
							title: validatedData.title,
							description: validatedData.content,
							dueDate: validatedData.due_on,
							hasTime: validatedData.has_time ?? false,
							userId: user.id
						})
					});

					const calendarResult = await response.json();

					if (!calendarResult.success) {
						console.error('Failed to create calendar event:', calendarResult.error);
						displayMessage($t('card.calendar_event_failed'));
					}
				} catch (error) {
					console.error('Failed to create calendar event:', error);
					displayMessage($t('card.calendar_event_failed'));
				}
			}

			// Images are stored as soon as they are added (CardImageManager), not here.
			if (!isAuto) {
				const done = list ? $t('todo.card_moved_to', { list: list.name }) : $t('card.card_updated');
				displayMessage(done, 1500, true);
				setTimeout(() => onClose(), 300);
			}
		} catch (error) {
			console.error('CardDetailView: An error occurred in saveTodo():', error);
			if (error instanceof z.ZodError) {
				validationErrors = {};
				error.issues.forEach((issue) => {
					if (issue.path[0]) {
						validationErrors[issue.path[0] as string] = issue.message;
					}
				});
			}
		} finally {
			isSubmitting = false;
		}
	}

	const lastOn = (listId: string) =>
		Math.max(0, ...(todosStore.todosByList().get(listId) ?? []).map((t) => t.sort_order ?? 0)) + 1;

	async function handleClose() {
		if (autoSaveTimeout) {
			clearTimeout(autoSaveTimeout);
			autoSaveTimeout = null;
		}
		if (hasUnsavedChanges && !isSubmitting) {
			await saveTodo({ isAuto: true });
		}
		onClose();
	}

	async function deleteTodo() {
		if (!todo || !confirm($t('card.delete_card_confirm'))) return;

		const result = await todosStore.deleteTodo(todo.id);
		if (result.success) {
			displayMessage($t('card.card_deleted'), 1500, true);
			onClose();
		} else {
			displayMessage(result.message || $t('card.delete_failed'));
		}
	}

	function handleContentVoice(transcript: string) {
		if (editor) {
			const editorInstance = get(editor);
			// Insert at cursor position instead of replacing all content
			editorInstance.commands.insertContent(transcript);
		}
	}

	function getEditorContext(): { contentBefore: string; contentAfter: string } {
		if (!editor) return { contentBefore: '', contentAfter: '' };

		const editorInstance = get(editor);
		const { from } = editorInstance.state.selection;
		const doc = editorInstance.state.doc;

		// Get text content before cursor
		const contentBefore = doc.textBetween(0, from, '\n');
		// Get text content after cursor
		const contentAfter = doc.textBetween(from, doc.content.size, '\n');

		return { contentBefore, contentAfter };
	}

	function handleVoiceError(error: string) {
		displayMessage(error, 3000, false);
	}

	function handleAITaskResult(result: string) {
		if (editor) {
			const editorInstance = get(editor);
			// Insert AI task result at cursor position
			editorInstance.commands.insertContent(result);
		}
	}

	async function runPlanPass(todoId: string, content: string, title: string) {
		try {
			const res = await fetch('/api/ai/plan', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ content, title })
			});
			if (!res.ok) return;
			const data = await res.json();
			if (data.changed) {
				todosStore.updateTodo(todoId, { content: data.content });
			}
		} catch {
			// Non-blocking: silently ignore plan pass errors
		}
	}

	function getCleanContent(): string {
		if (!editor) return todo.content || '';
		const editorInstance = get(editor);
		// Get text content without HTML tags
		return editorInstance.getText();
	}

	export function save() {
		return saveTodo();
	}
</script>

{#snippet saveButtons()}
	<div class="flex shrink-0 gap-2">
		<MoveToAgentList {todo} disabled={isMoving} onMove={moveTo} />
		<Button onclick={() => saveTodo()} disabled={isSubmitting} size="sm">
			{isSubmitting ? $t('common.saving') : $t('common.save')}
		</Button>
	</div>
{/snippet}

<Card class="relative">
	<Button
		variant="ghost"
		size="sm"
		onclick={handleClose}
		class="absolute top-2 right-2 z-10 h-7 w-7 p-0"
	>
		<X class="h-3.5 w-3.5" />
	</Button>

	<CardHeader class="pr-12 pb-4">
		{#if taskFileUrl}
			<a
				href={taskFileUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="mb-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
				title={$t('card.task_file_notice')}
			>
				<ExternalLink class="h-3 w-3 shrink-0" />
				<span class="truncate">{todo.task_file_path}</span>
			</a>
		{/if}
		<div class="mb-3 flex flex-wrap items-start justify-between gap-2">
			<div class="flex items-center gap-1.5 text-xs text-muted-foreground">
				{#if isSubmitting}
					<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500"></span>
					{$t('card.auto_saving') || 'Saving…'}
				{:else if hasUnsavedChanges}
					<span class="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
					{$t('card.unsaved_changes') || 'Unsaved changes'}
				{:else}
					<span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
					{$t('card.all_changes_saved') || 'All changes saved'}
				{/if}
			</div>
		</div>
		<div class="mb-3 flex flex-wrap items-start justify-between gap-2">
			<div class="flex flex-1 flex-wrap items-center gap-2">
				{#if todo.list}
					<Badge variant="secondary" class="text-xs">
						{todo.list.name}
					</Badge>
				{/if}
				{#if editData.priority}
					<Badge class="{getPriorityColor(editData.priority)} text-xs text-white">
						{getPriorityLabel(editData.priority, $t)}
					</Badge>
				{/if}
				<CardLabelManager {todo} />
			</div>

			{@render saveButtons()}
		</div>

		<div class="mb-3 flex flex-wrap items-center gap-2">
			<CardAssignee {todo} />
			<CardSubscribers {todo} />
		</div>

		<div class="space-y-4">
			<div>
				<Label for="title">{$t('card.title_label')}</Label>
				<Input
					id="title"
					bind:value={editData.title}
					class="text-lg font-semibold"
					placeholder={$t('card.title_placeholder')}
				/>
				{#if validationErrors.title}
					<p class="mt-1 text-xs text-red-500">{validationErrors.title}</p>
				{/if}
			</div>
		</div>
	</CardHeader>

	<CardContent class="space-y-6">
		<div>
			<Label class="mb-2">{$t('card.description_label')}</Label>
			<div class="space-y-2">
				<RichTextEditor bind:editor content={todo.content || ''} />
				<div class="flex items-center gap-1.5 rounded-md border bg-muted/30 px-3 py-2">
					<VoiceInput
						onTranscript={handleContentVoice}
						onError={handleVoiceError}
						disabled={isSubmitting}
						title={editData.title || ''}
						getContext={getEditorContext}
						useContextualCorrection={!!editor}
					/>
					<AITaskButton
						onResult={handleAITaskResult}
						title={editData.title || ''}
						content={getCleanContent()}
						disabled={isSubmitting}
						minimal={true}
					/>
					<div class="flex-1"></div>
					<span class="text-xs text-muted-foreground">
						{$t('ai.toolbar_hint') || 'Voice input or AI task'}
					</span>
				</div>
			</div>
			{#if validationErrors.content}
				<p class="mt-1 text-xs text-red-500">{validationErrors.content}</p>
			{/if}
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div class="space-y-3">
				<Label for="due_on" class="mb-2 flex items-center gap-2">
					<CalendarIcon class="h-4 w-4" />
					{$t('card.due_date_label')}
				</Label>
				<Popover bind:open={datePickerOpen}>
					<PopoverTrigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="outline"
								class={cn(
									'w-full justify-start text-left font-normal',
									!selectedDate && 'text-muted-foreground'
								)}
							>
								<CalendarIcon class="mr-2 h-4 w-4" />
								{selectedDate
									? formatLocaleDate(
											new Date(selectedDate.year, selectedDate.month - 1, selectedDate.day),
											lang
										)
									: $t('card.pick_date')}
							</Button>
						{/snippet}
					</PopoverTrigger>
					<PopoverContent class="w-auto p-0" align="start">
						<CalendarPrimitive
							type="single"
							value={selectedDate}
							locale={lang}
							onValueChange={(date: DateValue | undefined) => {
								selectedDate = date;
								datePickerOpen = false;
							}}
						/>
					</PopoverContent>
				</Popover>

				{#if selectedDate}
					<div class="flex items-center gap-2">
						<Checkbox id="include-time" bind:checked={includeTime} />
						<label
							for="include-time"
							class="flex items-center gap-1 text-sm leading-none font-medium"
						>
							<Clock class="h-3.5 w-3.5" />
							{$t('card.include_time') || 'Include time'}
						</label>
					</div>

					{#if includeTime}
						<div class="flex items-center gap-2">
							<Clock class="h-4 w-4 text-muted-foreground" />
							<Input type="time" bind:value={dueTime} class="w-32" />
						</div>
					{/if}

					{#if hasCalendarConnected}
						<div class="flex items-center space-x-2">
							<Checkbox id="google-calendar" bind:checked={addToGoogleCalendar} />
							<label for="google-calendar" class="text-sm leading-none font-medium">
								{$t('card.add_to_google_calendar')}
							</label>
						</div>
					{/if}
				{/if}
			</div>

			<div>
				<Label for="priority" class="mb-2 flex items-center gap-2">
					<Tag class="h-4 w-4" />
					{$t('card.priority_label')}
				</Label>
				<select
					id="priority"
					bind:value={editData.priority}
					class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
				>
					<option value={null}>-</option>
					<option value="low">{$t('card.priority_low')}</option>
					<option value="medium">{$t('card.priority_medium')}</option>
					<option value="high">{$t('card.priority_high')}</option>
				</select>
			</div>

			{#if board?.settings?.enable_model_effort ?? true}
				<div>
					<Label for="agent-model" class="mb-2 flex items-center gap-2">
						{$t('card.agent_model_label')}
					</Label>
					<select
						id="agent-model"
						bind:value={editData.agent_model}
						class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
					>
						<option value={null}>{$t('card.agent_model_auto')}</option>
						<option value="fable-5.1">{$t('card.agent_model_fable_5_1')}</option>
						<option value="opus-5.6">{$t('card.agent_model_opus_5_6')}</option>
						<option value="opus-5">{$t('card.agent_model_opus_5')}</option>
						<option value="opus-4.8">{$t('card.agent_model_opus_4_8')}</option>
						<option value="opus-4.6">{$t('card.agent_model_opus_4_6')}</option>
						<option value="sonnet-5.6">{$t('card.agent_model_sonnet_5_6')}</option>
						<option value="sonnet-5">{$t('card.agent_model_sonnet_5')}</option>
						<option value="sonnet-4.6">{$t('card.agent_model_sonnet_4_6')}</option>
						<option value="haiku-4.5">{$t('card.agent_model_haiku_4_5')}</option>
						<option value="gemini-3.8">{$t('card.agent_model_gemini_3_8')}</option>
					</select>
				</div>

				<div>
					<Label for="agent-effort" class="mb-2 flex items-center gap-2">
						{$t('card.agent_effort_label')}
					</Label>
					<select
						id="agent-effort"
						bind:value={editData.agent_effort}
						class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
					>
						<option value={null}>{$t('card.agent_model_auto')}</option>
						<option value="low">{$t('card.agent_effort_low')}</option>
						<option value="medium">{$t('card.agent_effort_medium')}</option>
						<option value="high">{$t('card.agent_effort_high')}</option>
						<!-- Gemini thinks at low/medium/high only. -->
						{#if !editData.agent_model?.startsWith('gemini')}
							<option value="xhigh">{$t('card.agent_effort_xhigh')}</option>
							<option value="max">{$t('card.agent_effort_max')}</option>
						{/if}
					</select>
				</div>

				<div>
					<Label for="agent-machine" class="mb-2 flex items-center gap-2">
						{$t('card.agent_machine_label')}
					</Label>
					<select
						id="agent-machine"
						bind:value={editData.agent_machine}
						class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
					>
						{#if pinned}
							<option value={pinned}>{$t(`card.agent_machine_${pinned}`)}</option>
						{:else}
							<option value={null}>{$t('card.agent_machine_auto')}</option>
							{#each machinesFor(user?.email) as machine (machine)}
								<option value={machine}>{$t(`card.agent_machine_${machine}`)}</option>
							{/each}
						{/if}
					</select>
				</div>

				<!-- Writes `> Sessions:`: a bigger task ships a first part and files follow-ups for the rest. -->
				<div>
					<Label for="agent-sessions" class="mb-2 flex items-center gap-2">
						{$t('card.agent_sessions_label')}
					</Label>
					<select
						id="agent-sessions"
						bind:value={editData.agent_sessions}
						class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
					>
						<option value={null}>{$t('card.agent_sessions_one')}</option>
						<option value="multi">{$t('card.agent_sessions_multi')}</option>
						<option value="possible">{$t('card.agent_sessions_possible')}</option>
					</select>
				</div>

				<!-- Writes `> Plan first`: the agent's first run stops with a plan for you to approve. -->
				<div class="flex items-center gap-2 self-end pb-2">
					<Checkbox id="agent-plan-first" bind:checked={editData.agent_plan_first} />
					<label for="agent-plan-first" class="text-sm leading-none font-medium">
						{$t('card.agent_plan_first_label')}
					</label>
				</div>
			{/if}
		</div>

		{#if board?.settings?.enable_hour_tracking}
			<CardHourTracking
				bind:min_hours={editData.min_hours}
				bind:max_hours={editData.max_hours}
				bind:actual_hours={editData.actual_hours}
				bind:comment_hours={editData.comment_hours}
			/>
		{/if}

		<CardImageManager
			todoId={todo.id}
			initialImages={todo.uploads?.map((upload) => ({
				id: upload.id,
				file: null,
				preview: upload.url,
				isExisting: true
			})) || []}
		/>

		<CardComments {todo} {lang} />

		<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
			<Button variant="destructive" onclick={deleteTodo}>
				<X class="mr-2 h-4 w-4" />
				{$t('card.delete_card')}
			</Button>

			<div class="flex flex-wrap items-center justify-end gap-2">
				<Button variant="outline" onclick={handleClose}>
					{$t('common.close')}
				</Button>
				{@render saveButtons()}
			</div>
		</div>
	</CardContent>
</Card>

<style>
	:global(.ProseMirror) {
		outline: none;
	}

	:global(.ProseMirror p.is-editor-empty:first-child::before) {
		color: #adb5bd;
		content: attr(data-placeholder);
		float: left;
		height: 0;
		pointer-events: none;
	}

	:global(.ProseMirror h1) {
		font-size: 1.5rem;
		font-weight: 700;
		margin-top: 0.5rem;
		margin-bottom: 0.5rem;
	}

	:global(.ProseMirror h2) {
		font-size: 1.25rem;
		font-weight: 600;
		margin-top: 0.5rem;
		margin-bottom: 0.5rem;
	}

	:global(.ProseMirror ul),
	:global(.ProseMirror ol) {
		padding-left: 1.5rem;
		margin: 0.5rem 0;
	}

	:global(.ProseMirror code) {
		background-color: rgba(0, 0, 0, 0.05);
		border-radius: 0.25rem;
		padding: 0.125rem 0.25rem;
		font-family: monospace;
		font-size: 0.875em;
	}

	:global(.ProseMirror ul[data-type='taskList']) {
		list-style: none;
		padding-left: 0;
	}

	:global(.ProseMirror ul[data-type='taskList'] li) {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
	}

	:global(.ProseMirror ul[data-type='taskList'] li > label) {
		flex: 0 0 auto;
		margin-top: 0.125rem;
	}

	:global(.ProseMirror ul[data-type='taskList'] li > div) {
		flex: 1 1 auto;
	}

	:global(.ProseMirror ul[data-type='taskList'] input[type='checkbox']) {
		appearance: none;
		-webkit-appearance: none;
		width: 1.125rem;
		height: 1.125rem;
		border: 2px solid #d1d5db;
		border-radius: 0.25rem;
		cursor: pointer;
		position: relative;
		background-color: white;
		transition: all 0.15s ease;
		flex-shrink: 0;
	}

	:global(.dark .ProseMirror ul[data-type='taskList'] input[type='checkbox']) {
		border-color: #4b5563;
		background-color: #1f2937;
	}

	:global(.ProseMirror ul[data-type='taskList'] input[type='checkbox']:hover) {
		border-color: #9ca3af;
	}

	:global(.dark .ProseMirror ul[data-type='taskList'] input[type='checkbox']:hover) {
		border-color: #6b7280;
	}

	:global(.ProseMirror ul[data-type='taskList'] input[type='checkbox']:checked) {
		background-color: hsl(142 76% 36%);
		border-color: hsl(142 76% 36%);
	}

	:global(.dark .ProseMirror ul[data-type='taskList'] input[type='checkbox']:checked) {
		background-color: hsl(142 70% 30%);
		border-color: hsl(142 70% 30%);
	}

	:global(.ProseMirror ul[data-type='taskList'] input[type='checkbox']:checked::after) {
		content: '';
		position: absolute;
		left: 0.28rem;
		top: 0.07rem;
		width: 0.375rem;
		height: 0.625rem;
		border: solid white;
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
	}

	:global(.toolbar-checkbox) {
		appearance: none;
		-webkit-appearance: none;
		width: 0.875rem;
		height: 0.875rem;
		border: 1.5px solid #9ca3af;
		border-radius: 0.25rem;
		cursor: pointer;
		position: relative;
		background-color: white;
		transition: all 0.15s ease;
		margin: 0;
		pointer-events: none;
	}

	:global(.dark .toolbar-checkbox) {
		border-color: #4b5563;
		background-color: #1f2937;
	}

	:global(button:hover .toolbar-checkbox) {
		border-color: #6b7280;
	}

	:global(.dark button:hover .toolbar-checkbox) {
		border-color: #6b7280;
	}
</style>
