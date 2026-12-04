/** @file src/routes/api/transcribe/+server.ts — Groq transcription with the caller's own key.
 * Whisper on the device (src/lib/voice) is the default and needs no server (#276). */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!(await locals.auth())?.user) return json({ error: 'Not authenticated' }, { status: 401 });
	try {
		const formData = await request.formData();
		const audio = formData.get('audio') as File | null;
		const groqApiKey = formData.get('groqApiKey') as string | null;
		if (!audio) return json({ error: 'No audio file provided' }, { status: 400 });
		if (!groqApiKey) return json({ error: 'Groq API key not configured' }, { status: 400 });

		const transcribeForm = new FormData();
		transcribeForm.append('file', audio, 'audio.webm');
		transcribeForm.append('model', 'whisper-large-v3');
		transcribeForm.append('response_format', 'json');

		const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
			method: 'POST',
			headers: { Authorization: `Bearer ${groqApiKey}` },
			body: transcribeForm
		});
		if (!response.ok) {
			console.error('Transcription API error:', await response.text());
			return json({ error: 'Transcription failed' }, { status: 502 });
		}
		const data = await response.json();
		return json({ text: data.text || '', success: true });
	} catch (error) {
		console.error('Transcribe API error:', error);
		return json({ error: 'Transcription service unavailable' }, { status: 500 });
	}
};
