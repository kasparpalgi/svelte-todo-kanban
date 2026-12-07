<!-- @file src/routes/[lang]/logs/+page.svelte -->
<!-- This tab's own log, every level, kept in memory: what Sentry does not have (#279).
     Errors and warnings also went to Sentry; the D1 logs table is no longer written. -->
<script lang="ts">
	import { loggingStore } from '$lib/stores/logging.svelte';
	import type { LogEntry } from '$lib/types/common';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Badge } from '$lib/components/ui/badge';
	import { Download, Trash2 } from 'lucide-svelte';
	import { t } from '$lib/i18n';

	type Level = LogEntry['level'];
	const LEVELS: Level[] = ['error', 'warn', 'info', 'debug'];
	const VARIANTS = {
		error: 'destructive',
		warn: 'secondary',
		info: 'default',
		debug: 'outline'
	} as const;

	let level = $state<Level | 'all'>('all');
	let component = $state('');
	let search = $state('');

	const logs = $derived(
		loggingStore.logs.filter(
			(log) =>
				(level === 'all' || log.level === level) &&
				log.component.toLowerCase().includes(component.trim().toLowerCase()) &&
				log.message.toLowerCase().includes(search.trim().toLowerCase())
		)
	);

	function exportLogs() {
		const blob = new Blob([loggingStore.exportLogs()], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `logs-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(a.href);
	}
</script>

<svelte:head>
	<title>{$t('logs.title')} - ToDzz</title>
</svelte:head>

<div class="container mx-auto max-w-5xl p-4 sm:p-6">
	<h1 class="mb-1 text-2xl font-bold">{$t('logs.title')}</h1>
	<p class="mb-6 text-sm text-muted-foreground">{$t('logs.subtitle')}</p>

	<div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
		<div class="space-y-1">
			<Label for="level">{$t('logs.level')}</Label>
			<select
				id="level"
				bind:value={level}
				class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
			>
				<option value="all">{$t('logs.all_levels')}</option>
				{#each LEVELS as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</div>
		<div class="space-y-1">
			<Label for="component">{$t('logs.component')}</Label>
			<Input id="component" bind:value={component} />
		</div>
		<div class="space-y-1">
			<Label for="search">{$t('logs.search')}</Label>
			<Input id="search" bind:value={search} />
		</div>
	</div>

	<div class="mb-4 flex flex-wrap items-center gap-2">
		<Button variant="outline" size="sm" onclick={exportLogs} disabled={logs.length === 0}>
			<Download class="mr-2 h-4 w-4" />
			{$t('logs.export')}
		</Button>
		<Button variant="outline" size="sm" onclick={() => loggingStore.clear()}>
			<Trash2 class="mr-2 h-4 w-4" />
			{$t('logs.clear')}
		</Button>
		<span class="text-sm text-muted-foreground">
			{$t('logs.count', { count: logs.length, total: loggingStore.logs.length })}
		</span>
	</div>

	{#if logs.length === 0}
		<p class="py-8 text-center text-muted-foreground">{$t('logs.empty')}</p>
	{:else}
		<ul class="space-y-2">
			{#each logs as log (log.id)}
				<li class="rounded-lg border p-3">
					<div class="mb-1 flex flex-wrap items-center gap-2">
						<Badge variant={VARIANTS[log.level]} class="uppercase">{log.level}</Badge>
						<span class="font-mono text-sm font-semibold">{log.component}</span>
						<span class="ml-auto text-xs text-muted-foreground">
							{log.timestamp.toLocaleTimeString()}
						</span>
					</div>
					<p class="text-sm break-words">{log.message}</p>
					{#if log.data}
						<details class="mt-1">
							<summary class="cursor-pointer text-xs text-muted-foreground">
								{$t('logs.data')}
							</summary>
							<pre class="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(
									log.data,
									null,
									2
								)}</pre>
						</details>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
