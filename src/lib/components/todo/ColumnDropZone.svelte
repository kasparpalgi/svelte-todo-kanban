<!-- @file src/lib/components/todo/ColumnDropZone.svelte -->
<!-- Fills the space below a list shorter than its neighbours. While a card is dragged it shows
     that the card can be dropped right there, without going up to the list itself (#287).
     TodoKanban does the hit-testing, on the whole column. -->
<script lang="ts">
	import { t } from '$lib/i18n';

	let { listName, active, over }: { listName: string; active: boolean; over: boolean } = $props();

	const LABEL_HEIGHT = 40;

	let zone = $state<HTMLElement>();
	let height = $state(0);
	let innerHeight = $state(0);
	let scrollY = $state(0);

	// Kept mid-screen: next to a long list the top of the zone is often scrolled out of view.
	// Not `position: sticky`, which the board's own horizontal scroller would capture.
	const labelTop = $derived.by(() => {
		if (!active || !zone) return 0;
		const zoneTop = zone.getBoundingClientRect().top + window.scrollY;
		const middle = scrollY + innerHeight / 2 - zoneTop;
		return Math.max(0, Math.min(middle, height - LABEL_HEIGHT));
	});
</script>

<svelte:window bind:innerHeight bind:scrollY />

<div bind:this={zone} bind:clientHeight={height} class="relative min-h-0 flex-1">
	{#if active && height > LABEL_HEIGHT + 8}
		<div
			data-testid="column-drop-zone"
			class="pointer-events-none absolute inset-x-0 top-2 bottom-0 rounded-xl border-2 border-dashed transition-colors {over
				? 'border-primary/60 bg-primary/10 text-foreground'
				: 'border-muted-foreground/20 bg-muted/20 text-muted-foreground'}"
		></div>
		<p
			class="pointer-events-none absolute inset-x-2 truncate pt-4 text-center text-xs {over
				? 'font-medium text-foreground'
				: 'text-muted-foreground'}"
			style="top: {labelTop}px"
		>
			{$t('todo.drop_in_list', { list: listName })}
		</p>
	{/if}
</div>
