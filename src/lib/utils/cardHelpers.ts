/** @file src/lib/utils/cardHelpers.ts  */
import { z } from 'zod';
import { AGENT_MACHINES } from './agentMachine';

export const todoEditSchema = z.object({
	title: z.string().min(1, 'Title is required').max(200).trim(),
	content: z.string().max(500000).optional(),
	due_on: z.string().nullable().optional(),
	has_time: z.boolean().optional(),
	priority: z.enum(['low', 'medium', 'high']).nullable(),
	min_hours: z.number().positive().nullable().optional(),
	max_hours: z.number().positive().nullable().optional(),
	actual_hours: z.number().positive().nullable().optional(),
	comment_hours: z.string().max(10000).optional(),
	agent_model: z
		.enum([
			'fable',
			'opus',
			'sonnet',
			'haiku',
			'fable-5.1',
			'opus-5.6',
			'opus-5.5',
			'opus-5',
			'opus-4.8',
			'opus-4.6',
			'sonnet-5.6',
			'sonnet-5.5',
			'sonnet-5',
			'sonnet-4.6',
			'haiku-4.5',
			'gemini-3.8'
		])
		.nullable()
		.optional(),
	agent_effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).nullable().optional(),
	// Only the machines a runner actually answers to. A card naming anything else would
	// produce a task file no runner claims, and it would sit in the queue silently.
	agent_machine: z.enum(AGENT_MACHINES).nullable().optional(),
	agent_plan_first: z.boolean().optional(),
	agent_sessions: z.enum(['multi', 'possible']).nullable().optional()
});

export function formatLocalizedDate(dateString: string, lang: string): string {
	const date = new Date(dateString);
	return date.toLocaleDateString(lang, {
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});
}

export function getPriorityColor(priority: string): string {
	switch (priority) {
		case 'high':
			return 'bg-red-500';
		case 'medium':
			return 'bg-orange-500';
		case 'low':
			return 'bg-blue-500';
		default:
			return 'bg-gray-500';
	}
}

export function getPriorityLabel(
	priority: 'low' | 'medium' | 'high',
	t: (key: string) => string
): string {
	const key = `card.priority_${priority}` as const;
	return t(key);
}

export function calculateAverageHours(minHours: number | null, maxHours: number | null): string {
	if (minHours && maxHours) {
		return ((minHours + maxHours) / 2).toFixed(1);
	}
	return '?';
}
