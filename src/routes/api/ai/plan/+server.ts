/** @file src/routes/api/ai/plan/+server.ts */
import { json } from '@sveltejs/kit';
import { toPlainText } from '$lib/utils/markdown';
import { completeAi } from '$lib/server/ai';
import type { RequestHandler } from './$types';

const PLAN_THRESHOLD = 300;
/** An HTML comment is also a comment in Markdown — it stays invisible in both formats. */
const PLANNED_MARKER = '<!-- planned -->';

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const { todoId, content, title, model } = await request.json();

	if (!content || typeof content !== 'string') {
		return json({ error: 'content is required' }, { status: 400 });
	}

	// Idempotency guard — never plan twice (before any key/plan work).
	if (content.includes(PLANNED_MARKER)) {
		return json({ changed: false, content });
	}

	const plainText = toPlainText(content);

	// Length gate — short cards don't need planning (and shouldn't trigger the
	// free-plan "add a key" prompt).
	if (plainText.length < PLAN_THRESHOLD) {
		return json({ changed: false, content });
	}

	const titleContext = title ? `Task title: "${title}"\n\n` : '';
	const prompt = `${titleContext}The following is a raw voice note. Extract a clear, actionable task description from it.

IMPORTANT: Keep the SAME LANGUAGE as the voice note. Do NOT translate.

Voice note:
"""
${plainText}
"""

Return ONLY the task description formatted as Markdown (paragraphs, **bold**, *italic*, \`-\` bullet lists, \`##\`/\`###\` headings). No HTML. No code fence around the whole answer. No explanation. No meta-commentary about what you did.`;

	try {
		const { answer, errorResponse } = await completeAi(
			{ locals, platform },
			{ prompt, model, maxTokens: 2000, todoId }
		);
		if (errorResponse) return errorResponse;
		const structuredMarkdown = answer.text;

		if (!structuredMarkdown) {
			return json({ changed: false, content });
		}

		const rawNote = `## Raw voice note\n\n${plainText}`;
		const plannedContent = `${PLANNED_MARKER}\n\n${structuredMarkdown}\n\n${rawNote}`;

		return json({ changed: true, content: plannedContent });
	} catch (error) {
		console.error('Plan API error:', error);
		return json({ error: 'AI service temporarily unavailable' }, { status: 500 });
	}
};
