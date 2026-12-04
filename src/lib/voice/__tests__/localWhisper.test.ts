import { describe, expect, it } from 'vitest';
import { whisperLanguage, whisperModel } from '../localWhisper';

describe('local Whisper choice', () => {
	it('uses base for English and small for the other languages', () => {
		expect(whisperModel('en')).toBe('onnx-community/whisper-base');
		expect(whisperModel('et')).toBe('onnx-community/whisper-small');
		expect(whisperModel('cs')).toBe('onnx-community/whisper-small');
	});

	it('names the spoken language, so Whisper transcribes instead of translating', () => {
		expect(whisperLanguage('et')).toBe('estonian');
		expect(whisperLanguage('cs')).toBe('czech');
		expect(whisperLanguage('xx')).toBe('english');
	});
});
