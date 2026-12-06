/** @file src/lib/voice/whisper.worker.ts — Whisper speech-to-text on the device (#276).
 * transformers.js comes from jsDelivr and the model from the Hugging Face hub, both cached by
 * the browser after the first use, so nothing is bundled and no audio leaves the device. */
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

type Transcriber = (audio: Float32Array, opts: object) => Promise<{ text: string }>;
type Device = 'webgpu' | 'wasm';
const loaded = new Map<string, Promise<Transcriber>>();

/** Mobile GPUs can lose the device mid-run (#278): after one failure the CPU does the work. */
let gpuFailed = false;

async function load(model: string, device: Device): Promise<Transcriber> {
	const { pipeline } = await import(/* @vite-ignore */ LIB);
	const progress_callback = (p: { status: string; progress?: number }) => {
		if (p.status === 'progress') self.postMessage({ type: 'progress', value: p.progress ?? 0 });
	};
	// A quantized encoder makes Whisper loop on one phrase; the decoder takes 8 bits fine.
	const decoder_model_merged = device === 'webgpu' ? 'q4' : 'q8';
	return pipeline('automatic-speech-recognition', model, {
		device,
		dtype: { encoder_model: 'fp32', decoder_model_merged },
		progress_callback
	});
}

async function pick(): Promise<Device> {
	if (gpuFailed) return 'wasm';
	const gpu = await (navigator as any).gpu?.requestAdapter().catch(() => null);
	return gpu ? 'webgpu' : 'wasm';
}

async function run(model: string, device: Device, audio: Float32Array, language: string) {
	const key = `${model}|${device}`;
	if (!loaded.has(key)) loaded.set(key, load(model, device));
	const transcribe = await loaded.get(key)!.catch((err) => {
		loaded.delete(key); // let the next try download again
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
	return out.text.trim();
}

self.onmessage = async (
	e: MessageEvent<{ audio: Float32Array; model: string; language: string; noGpu?: boolean }>
) => {
	const { audio, model, language, noGpu } = e.data;
	if (noGpu) gpuFailed = true;
	const device = await pick();
	try {
		self.postMessage({ type: 'done', text: await run(model, device, audio, language) });
	} catch (err) {
		if (device === 'webgpu') {
			gpuFailed = true;
			for (const key of loaded.keys()) if (key.endsWith('|webgpu')) loaded.delete(key);
			try {
				const text = await run(model, 'wasm', audio, language);
				self.postMessage({ type: 'done', text, gpuFailed: true });
				return;
			} catch (cpuErr) {
				err = cpuErr;
			}
		}
		self.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
	}
};
