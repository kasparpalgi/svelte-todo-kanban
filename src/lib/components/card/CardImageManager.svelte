<!-- @file src/lib/components/card/CardImageManager.svelte -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { t } from '$lib/i18n';
	import { displayMessage } from '$lib/stores/errorSuccess.svelte';
	import { loggingStore } from '$lib/stores/logging.svelte';
	import { todosStore } from '$lib/stores/todos.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import { X, ImageIcon, LoaderCircle } from 'lucide-svelte';
	import CardImageViewer from './CardImageViewer.svelte';
	import { clipboardImages, splitImages, uploadCardImage } from './uploadCardImage';
	import type { TodoImage } from '$lib/types/imageUpload';
	import type { CardImageProps } from '$lib/types/todo';

	let { todoId, initialImages = [], readOnly = false }: CardImageProps = $props();

	// Seeded once; this component owns the list after mount (uploads/removals).
	let images = $state<TodoImage[]>(untrack(() => initialImages));
	let isDragOver = $state(false);
	let fileInput = $state<HTMLInputElement>();
	let selectedImage = $state<TodoImage | null>(null);

	function handleDragOver(event: DragEvent) {
		event.preventDefault();
		isDragOver = true;
	}

	function handleDragLeave(event: DragEvent) {
		event.preventDefault();
		isDragOver = false;
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		isDragOver = false;
		addFiles(Array.from(event.dataTransfer?.files || []));
	}

	function handleFileSelect(event: Event) {
		const target = event.target as HTMLInputElement;
		addFiles(Array.from(target.files || []));
		target.value = '';
	}

	// Ctrl/Cmd+V anywhere in the open card attaches a copied image or screenshot.
	function handlePaste(event: ClipboardEvent) {
		if (readOnly) return;
		const files = clipboardImages(event.clipboardData);
		if (files.length === 0) return;
		event.preventDefault();
		addFiles(files);
	}

	function addFiles(files: File[]) {
		const { images: accepted, rejected } = splitImages(files);
		if (rejected > 0) displayMessage($t('card.some_files_rejected'));
		accepted.forEach(upload);
	}

	/** Shows the image at once, then stores it; it stays on the card without a Save. */
	async function upload(file: File) {
		const id = crypto.randomUUID();
		const preview = URL.createObjectURL(file);
		images = [...images, { id, file, preview, isUploading: true }];
		try {
			const stored = await uploadCardImage(todoId, file);
			images = images.map((img) =>
				img.id === id ? { id: stored.id, file: null, preview: stored.url, isExisting: true } : img
			);
			displayMessage($t('card.image_attached'), 1500, true);
		} catch (error) {
			images = images.filter((img) => img.id !== id);
			loggingStore.error('CardImageManager', 'Image upload failed', { error });
			displayMessage(error instanceof Error ? error.message : $t('card.image_upload_failed'));
		} finally {
			URL.revokeObjectURL(preview);
		}
	}

	async function removeImage(imageId: string) {
		const before = images;
		images = images.filter((img) => img.id !== imageId); // optimistic
		const result = await todosStore.deleteUpload(imageId);
		if (!result.success) {
			images = before;
			displayMessage(result.message);
		}
	}
</script>

<svelte:window onpaste={handlePaste} />

<div
	role="region"
	aria-label={$t('card.attachments')}
	class="rounded-lg transition-colors {isDragOver ? 'bg-primary/5 ring-2 ring-primary' : ''}"
	ondragover={readOnly ? undefined : handleDragOver}
	ondragleave={readOnly ? undefined : handleDragLeave}
	ondrop={readOnly ? undefined : handleDrop}
>
	<Label class="mb-2 flex items-center gap-2">
		<ImageIcon class="h-4 w-4" />
		{$t('card.attachments')} ({images.filter((img) => img.isExisting).length})
	</Label>

	{#if images.length > 0}
		<div class="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
			{#each images as image (image.id)}
				<div class="group relative">
					<button
						type="button"
						disabled={image.isUploading}
						onclick={() => (selectedImage = image)}
						class="block h-24 w-full overflow-hidden rounded border transition-all hover:shadow-md"
					>
						<img
							src={image.preview}
							alt={$t('common.attachment')}
							class="h-full w-full object-cover transition-transform group-hover:scale-105"
						/>
					</button>
					{#if image.isUploading}
						<div
							class="absolute inset-0 flex items-center justify-center rounded bg-background/60"
							role="status"
							aria-label={$t('card.image_uploading')}
						>
							<LoaderCircle class="h-6 w-6 animate-spin text-primary" />
						</div>
					{:else if !readOnly}
						<Button
							type="button"
							size="sm"
							variant="destructive"
							class="absolute top-1 right-1 h-6 w-6 p-0 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
							aria-label={$t('common.delete')}
							onclick={() => removeImage(image.id)}
						>
							<X class="h-3 w-3" />
						</Button>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	{#if !readOnly}
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
			<Button type="button" variant="outline" size="sm" onclick={() => fileInput?.click()}>
				<ImageIcon class="mr-2 h-4 w-4" />
				{$t('card.attach_images')}
			</Button>
			<span class="text-xs text-muted-foreground">{$t('card.attach_images_hint')}</span>
			<input
				bind:this={fileInput}
				type="file"
				multiple
				accept="image/*"
				onchange={handleFileSelect}
				class="hidden"
			/>
		</div>
	{/if}
</div>

{#if selectedImage}
	<CardImageViewer src={selectedImage.preview} onClose={() => (selectedImage = null)} />
{/if}
