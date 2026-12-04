/** @file src/lib/voice/whisper.worker.ts — Whisper speech-to-text on the device (#276).
 * transformers.js comes from jsDelivr and the model from the Hugging Face hub, both cached by
 * the browser after the first use, so nothing is bundled and no audio leaves the device. */
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

type Transcriber = (audio: Float32Array, opts: object) => Promise<{ text: string }>;
const loaded = new Map<string, Promise<Transcriber>>();

async function load(model: string): Promise<Transcriber> {
	const { pipeline } = await import(/* @vite-ignore */ LIB);
	const progress_callback = (p: { status: string; progress?: number }) => {
		if (p.status === 'progress') self.postMessage({ type: 'progress', value: p.progress ?? 0 });
	};
	const gpu = await (navigator as any).gpu?.requestAdapter().catch(() => null);
	if (gpu) {
		try {
			return await pipeline('automatic-speech-recognition', model, {
				device: 'webgpu',
				dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
				progress_callback
			});
		} catch {
			// some GPUs fail at session creation: fall back to the CPU
		}
	}
	// A quantized encoder makes Whisper loop on one phrase; the decoder takes 8 bits fine.
	return pipeline('automatic-speech-recognition', model, {
		device: 'wasm',
		dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
		progress_callback
	});
}

self.onmessage = async (e: MessageEvent<{ audio: Float32Array; model: string; language: string }>) => {
	const { audio, model, language } = e.data;
	try {
		if (!loaded.has(model)) loaded.set(model, load(model));
		const transcribe = await loaded.get(model)!.catch((err) => {
			loaded.delete(model); // let the next try download again
			throw err;
		});
		// Speech is ~3 tokens a second: the cap stops a hallucination loop early.
		const max_new_tokens = Math.min(440, Math.ceil((audio.length / 16000) * 8) + 16);
		const out = await transcribe(audio, {
			language,
			task: 'transcribe',
			chunk_length_s: 30,
			max_new_tokens
		});
		self.postMessage({ type: 'done', text: out.text.trim() });
	} catch (err) {
		self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
	}
};
