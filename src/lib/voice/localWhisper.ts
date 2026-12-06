/** @file src/lib/voice/localWhisper.ts — transcribe a recording with Whisper on the device (#276). */

const LANGUAGES: Record<string, string> = { en: 'english', et: 'estonian', cs: 'czech' };

/** Base (~80 MB) is good for English; other languages need small (~250 MB). */
export function whisperModel(locale: string): string {
	return locale === 'en' ? 'onnx-community/whisper-base' : 'onnx-community/whisper-small';
}

export function whisperLanguage(locale: string): string {
	return LANGUAGES[locale] ?? 'english';
}

let worker: Worker | null = null;

/** Set once this device's GPU fails a run (#278): a lost GPU device can leave the worker's
 * ONNX runtime broken, so the retry gets a fresh worker and later visits use the CPU. */
const NO_GPU = 'whisper-no-gpu';

/** Phone GPUs lose the device under Whisper's load (#278): phones use the CPU. */
function gpuAllowed(): boolean {
	const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
	return !mobile && localStorage.getItem(NO_GPU) !== '1';
}

/** Whisper wants 16 kHz mono samples; the browser's own decoder resamples. */
async function toMono16k(blob: Blob): Promise<Float32Array> {
	const ctx = new AudioContext({ sampleRate: 16000 });
	try {
		const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
		const mono = new Float32Array(decoded.length);
		for (let c = 0; c < decoded.numberOfChannels; c++) {
			const data = decoded.getChannelData(c);
			for (let i = 0; i < data.length; i++) mono[i] += data[i] / decoded.numberOfChannels;
		}
		return mono;
	} finally {
		await ctx.close();
	}
}

function run(
	audio: Float32Array,
	locale: string,
	gpu: boolean,
	onProgress: (percent: number) => void
): Promise<{ text: string } | { error: string; device: string }> {
	worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
	const w = worker;
	return new Promise((resolve) => {
		w.onmessage = (e) => {
			const msg = e.data;
			if (msg.type === 'progress') onProgress(Math.round(msg.value));
			else if (msg.type === 'done') resolve({ text: msg.text });
			else resolve({ error: msg.message, device: msg.device });
		};
		w.onerror = (e) => resolve({ error: e.message || 'Whisper worker failed', device: 'unknown' });
		const model = whisperModel(locale);
		w.postMessage({ audio, model, language: whisperLanguage(locale), gpu });
	});
}

/** Resolves with the text; `onProgress` gets 0–100 while the model downloads (first use only). */
export async function transcribeLocally(
	blob: Blob,
	locale: string,
	onProgress: (percent: number) => void = () => {}
): Promise<string> {
	const audio = await toMono16k(blob);
	let result = await run(audio, locale, gpuAllowed(), onProgress);
	if ('error' in result && result.device !== 'wasm') {
		localStorage.setItem(NO_GPU, '1');
		worker?.terminate();
		worker = null;
		result = await run(audio, locale, false, onProgress);
	}
	if ('error' in result) throw new Error(result.error);
	return result.text;
}
