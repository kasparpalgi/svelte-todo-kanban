// @file src/lib/components/card/uploadCardImage.ts
import { todosStore } from '$lib/stores/todos.svelte';
import { upgradeStore } from '$lib/stores/upgrade.svelte';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Images under the size limit; the rest are rejected. */
export function splitImages(files: File[]): { images: File[]; rejected: number } {
	const images = files.filter((f) => f.type.startsWith('image/') && f.size <= MAX_IMAGE_BYTES);
	return { images, rejected: files.length - images.length };
}

/** Image files on the clipboard (a screenshot, a copied picture), if any. */
export function clipboardImages(data: DataTransfer | null): File[] {
	return Array.from(data?.files ?? []).filter((f) => f.type.startsWith('image/'));
}

/**
 * Stores the file in R2 and attaches it to the card.
 * Resolves to the new upload's id and url; throws with the server's reason.
 */
export async function uploadCardImage(
	todoId: string,
	file: File
): Promise<{ id: string; url: string }> {
	const body = new FormData();
	body.append('file', file);
	const res = await fetch('/api/upload', { method: 'POST', body });
	const stored = await res.json();
	if (!stored.success) {
		if (stored.upsell) upgradeStore.trigger(stored.upsell);
		throw new Error(stored.error || 'Upload failed');
	}
	const result = await todosStore.createUpload(todoId, stored.url);
	if (!result.success) throw new Error(result.message);
	const upload = result.data?.uploads?.find((u: { url: string }) => u.url === stored.url);
	if (!upload) throw new Error('Upload not found on card');
	return { id: upload.id, url: upload.url };
}
