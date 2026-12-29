/** @file src/lib/api/planPass.ts */
// Turns a long voice note on a saved card into a structured task (/api/ai/plan). With the
// project to read it takes up to a minute (#292), so the result is written only onto the card
// it was made from: same text, same list. Newer words win over the plan.
import { browser } from '$app/environment';
import { call } from '$lib/api/call';
import { loggingStore } from '$lib/stores/logging.svelte';
import { todosStore } from '$lib/stores/todos.svelte';

export async function runPlanPass(
	todoId: string,
	content: string,
	title: string
): Promise<'planned' | 'unchanged' | 'edited meanwhile' | 'failed'> {
	if (!browser) return 'unchanged';
	try {
		const before = await call('getTodo', { id: todoId });
		const res = await fetch('/api/ai/plan', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ todoId, content, title })
		});
		if (!res.ok) throw new Error(`Plan failed: ${res.status}`);
		const plan = await res.json();
		if (!plan.changed) return 'unchanged';
		const now = await call('getTodo', { id: todoId });
		if (!now || now.content !== before?.content || now.list?.id !== before?.list?.id) {
			return 'edited meanwhile';
		}
		const saved = await todosStore.updateTodo(todoId, { content: plan.content });
		return saved.success ? 'planned' : 'failed';
	} catch (error) {
		// The card is saved as written; only the plan is missing.
		loggingStore.warn('planPass', 'Could not plan the card', { error, todoId });
		return 'failed';
	}
}
