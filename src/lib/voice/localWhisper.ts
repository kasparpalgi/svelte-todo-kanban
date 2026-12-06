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

/** Set once this device's GPU fails a run (#278), so later visits go straight to the CPU. */
const NO_GPU = 'whisper-no-gpu';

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

/** Resolves with the text; `onProgress` gets 0–100 while the model downloads (first use only). */
export async function transcribeLocally(
	blob: Blob,
	locale: string,
	onProgress: (percent: number) => void = () => {}
): Promise<string> {
	const audio = await toMono16k(blob);
	worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
	const w = worker;
	return new Promise((resolve, reject) => {
		w.onmessage = (e) => {
			const msg = e.data;
			if (msg.type === 'progress') onProgress(Math.round(msg.value));
			else if (msg.type === 'done') {
				if (msg.gpuFailed) localStorage.setItem(NO_GPU, '1');
				resolve(msg.text);
			} else reject(new Error(msg.message));
		};
		w.onerror = (e) => reject(new Error(e.message || 'Whisper worker failed'));
		w.postMessage(
			{
				audio,
				model: whisperModel(locale),
				language: whisperLanguage(locale),
				noGpu: localStorage.getItem(NO_GPU) === '1'
			},
			[audio.buffer]
		);
	});
}
