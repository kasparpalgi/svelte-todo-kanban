/** @file src/routes/api/ai/+server.ts */
import { json } from '@sveltejs/kit';
import { completeAi } from '$lib/server/ai';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	const startTime = Date.now();

	try {
		const {
			text,
			type = 'correct',
			model,
			context,
			contentBefore,
			contentAfter,
			title
		} = await request.json();

		if (!text || typeof text !== 'string') {
			return json({ error: 'Text is required' }, { status: 400 });
		}

		let prompt = '';
		if (type === 'correct') {
			prompt = `Fix grammar, punctuation, and spelling in this voice-to-text transcription. Keep the original meaning and tone. Only return the corrected text, nothing else`;
			if (context) {
				prompt += `. ${context}`;
			}
			prompt += `:\n\n"${text}"`;
		} else if (type === 'contextual') {
			prompt = `You are helping a user add content to their document using voice input. Your task is to:
1. Fix grammar, punctuation, and spelling in the voice input
2. Consider the context of surrounding content to make it flow naturally
3. Optionally add a very short (1-2 sentence) helpful suggestion at the end if relevant

Context information:
${title ? `- Document/Card title: "${title}"` : ''}
${contentBefore ? `- Content before user input: "${contentBefore.slice(-200)}"` : '- This is at the beginning of the content'}
${contentAfter ? `- Content after user input: "${contentAfter.slice(0, 200)}"` : '- This is at the end of the content'}

User's voice input to correct:
"${text}"

Return only the corrected text (and optional suggestion), nothing else. Make sure it flows well with the surrounding content.`;
		} else if (type === 'summarize') {
			prompt = `You are a helpful assistant that creates concise summaries of web page content. Read the following web page content and provide a clear, informative summary in 2-3 sentences. Focus on the main topic and key points. Only return the summary, nothing else.\n\nWeb page content:\n\n"${text}"`;
		} else {
			prompt = `Improve this voice-to-text transcription by fixing grammar, adding proper punctuation, and making it more readable while keeping the original meaning`;
			if (context) {
				prompt += `. ${context}`;
			}
			prompt += `:\n\n"${text}"`;
		}

		const { answer, errorResponse } = await completeAi(
			{ locals, platform },
			{ prompt, model, maxTokens: 500 }
		);
		if (errorResponse) return errorResponse;
		const correctedText = answer.text || text;

		return json({
			original: text,
			corrected: correctedText,
			changed: correctedText !== text,
			model: answer.model,
			processingTime: Date.now() - startTime,
			cost: answer.cost,
			tokens: answer.tokens,
			success: true
		});
	} catch (error) {
		console.error('AI API error:', error);
		return json(
			{
				error: 'AI service temporarily unavailable',
				processingTime: Date.now() - startTime
			},
			{ status: 500 }
		);
	}
};
