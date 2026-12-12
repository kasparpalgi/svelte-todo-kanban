/** @file src/lib/components/card/__tests__/uploadCardImage.test.ts */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const createUpload = vi.fn();
const trigger = vi.fn();
vi.mock('$lib/stores/todos.svelte', () => ({ todosStore: { createUpload } }));
vi.mock('$lib/stores/upgrade.svelte', () => ({ upgradeStore: { trigger } }));

const { clipboardImages, splitImages, uploadCardImage, MAX_IMAGE_BYTES } = await import(
	'../uploadCardImage'
);

function file(type: string, size = 10): File {
	const f = new File(['x'], 'f', { type });
	Object.defineProperty(f, 'size', { value: size });
	return f;
}

function respond(body: unknown) {
	vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => body })));
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.unstubAllGlobals();
});

describe('splitImages', () => {
	it('keeps images under the limit and counts the rest', () => {
		const ok = file('image/png');
		const { images, rejected } = splitImages([
			ok,
			file('image/png', MAX_IMAGE_BYTES + 1),
			file('application/pdf')
		]);
		expect(images).toEqual([ok]);
		expect(rejected).toBe(2);
	});
});

describe('clipboardImages', () => {
	it('returns only image files from a paste', () => {
		const shot = file('image/png');
		const data = { files: [shot, file('text/plain')] } as unknown as DataTransfer;
		expect(clipboardImages(data)).toEqual([shot]);
	});

	it('is empty for a text paste or no clipboard', () => {
		expect(clipboardImages({ files: [] } as unknown as DataTransfer)).toEqual([]);
		expect(clipboardImages(null)).toEqual([]);
	});
});

describe('uploadCardImage', () => {
	it('stores the file, attaches it and returns the new upload', async () => {
		respond({ success: true, url: 'https://r2/a.png' });
		createUpload.mockResolvedValue({
			success: true,
			data: { uploads: [{ id: 'old', url: 'https://r2/b.png' }, { id: 'u1', url: 'https://r2/a.png' }] }
		});
		await expect(uploadCardImage('t1', file('image/png'))).resolves.toEqual({
			id: 'u1',
			url: 'https://r2/a.png'
		});
		expect(createUpload).toHaveBeenCalledWith('t1', 'https://r2/a.png');
	});

	it('throws the server reason and shows the upsell', async () => {
		respond({ success: false, error: 'Limit reached', upsell: 'uploads' });
		await expect(uploadCardImage('t1', file('image/png'))).rejects.toThrow('Limit reached');
		expect(trigger).toHaveBeenCalledWith('uploads');
		expect(createUpload).not.toHaveBeenCalled();
	});

	it('throws when attaching to the card fails', async () => {
		respond({ success: true, url: 'https://r2/a.png' });
		createUpload.mockResolvedValue({ success: false, message: 'Forbidden' });
		await expect(uploadCardImage('t1', file('image/png'))).rejects.toThrow('Forbidden');
	});
});
