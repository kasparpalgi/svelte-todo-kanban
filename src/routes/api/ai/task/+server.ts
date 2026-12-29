/** @file src/routes/api/ai/task/+server.ts */
import { json } from '@sveltejs/kit';
import { toPlainText } from '$lib/utils/markdown';
import { completeAi } from '$lib/server/ai';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const startTime = Date.now();

	try {
		const { task, title, content, model, todoId } = await request.json();

		if (!task || typeof task !== 'string') {
			return json({ error: 'Task is required' }, { status: 400 });
		}

		// Build context for AI
		let contextInfo = '';
		if (title) {
			contextInfo += `\n\nDocument/Card Title: "${title}"`;
		}
		if (content) {
			// Flatten Markdown (or legacy HTML) to prose for cleaner context
			const cleanContent = toPlainText(content);
			const contentPreview =
				cleanContent.length > 1000 ? cleanContent.slice(0, 1000) + '...' : cleanContent;
			contextInfo += `\n\nCurrent Content:\n${contentPreview}`;
		}

		const prompt = `You are an AI assistant helping a user with their task/note. The user has given you the following task:

"${task}"
${contextInfo}

Please complete this task thoughtfully. If it involves research or external information, clearly state that you're providing suggestions based on your knowledge (not live internet access).

IMPORTANT: Format your response as Markdown — it is inserted into a Markdown-backed rich text editor. Use:
- blank lines between paragraphs
- **bold** and *italic*
- \`-\` for bulleted lists, \`1.\` for numbered lists
- \`- [ ]\` for checklists
- \`##\` / \`###\` for headings
- \`[text](url)\` for links and \`\`\`lang fences for code

Do NOT use HTML tags. Do NOT wrap the whole answer in a code fence. Your response should be well-formatted and ready to be inserted into the document.`;

		// A high limit, to allow for reasoning and the answer.
		const { answer, errorResponse } = await completeAi(
			{ locals, platform },
			{ prompt, model, maxTokens: 16000, todoId }
		);
		if (errorResponse) return errorResponse;

		return json({
			task,
			result: answer.text,
			model: answer.model,
			processingTime: Date.now() - startTime,
			cost: answer.cost,
			tokens: answer.tokens,
			success: true
		});
	} catch (error) {
		console.error('AI task API error:', error);
		return json(
			{
				error: 'AI service temporarily unavailable',
				processingTime: Date.now() - startTime
			},
			{ status: 500 }
		);
	}
};
