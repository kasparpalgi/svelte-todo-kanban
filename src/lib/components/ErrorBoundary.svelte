<!-- @file src/lib/components/ErrorBoundary.svelte -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { loggingStore } from '$lib/stores/logging.svelte';
	import { isExtensionStack, isNetworkError as isTransportError } from '$lib/utils/networkError';
	import {
		Card,
		CardContent,
		CardDescription,
		CardHeader,
		CardTitle
	} from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { AlertCircle, RefreshCw, Home } from 'lucide-svelte';
	import { goto } from '$app/navigation';

	let { children, fallback } = $props<{
		children?: any;
		fallback?: any;
	}>();

	let error = $state<Error | null>(null);
	let errorInfo = $state<string | null>(null);

	function handleError(event: ErrorEvent) {
		error = event.error;
		errorInfo = event.error?.stack || event.message || 'Unknown error';

		// The Error itself: Sentry's own handler has it too, and drops the second one (#291)
		loggingStore.error('ErrorBoundary', 'Uncaught error', {
			error: event.error,
			filename: event.filename,
			lineno: event.lineno,
			colno: event.colno
		});

		event.preventDefault();
	}

	function handleUnhandledRejection(event: PromiseRejectionEvent) {
		const reason = event.reason;

		// Network errors (Failed to fetch, timeouts, ad blockers blocking requests) are
		// transient — stores already handle them gracefully. Don't crash the entire UI.
		const isNetworkError =
			isTransportError(reason) ||
			(reason instanceof Error && reason.message.startsWith('Failed to get JWT token'));
		const fromExtension = isExtensionStack(reason?.stack);

		const details = { reason: String(reason), error: reason, isNetworkError };
		if (isNetworkError && fromExtension) {
			// A browser extension wrapping fetch re-raises a failure request() already
			// logged — 220 duplicate error rows in Oct 2026 (#209). Console only.
			loggingStore.debug('ErrorBoundary', 'Extension re-raised a network failure', details);
		} else if (isNetworkError) {
			loggingStore.warn('ErrorBoundary', 'Unhandled network failure', details);
		} else {
			loggingStore.error('ErrorBoundary', 'Unhandled promise rejection', details);
		}

		event.preventDefault();

		if (!isNetworkError) {
			error = reason;
			errorInfo = reason?.stack || String(reason) || 'Unhandled promise rejection';
		}
	}

	function reload() {
		error = null;
		errorInfo = null;
		window.location.reload();
	}

	function goHome() {
		error = null;
		errorInfo = null;
		// The root redirects a signed-in user to their top board in their own locale.
		goto('/');
	}

	onMount(() => {
		window.addEventListener('error', handleError);
		window.addEventListener('unhandledrejection', handleUnhandledRejection);

		return () => {
			window.removeEventListener('error', handleError);
			window.removeEventListener('unhandledrejection', handleUnhandledRejection);
		};
	});
</script>

{#if error}
	{#if fallback}
		{@render fallback(error, errorInfo)}
	{:else}
		<div class="flex min-h-screen items-center justify-center bg-background p-4">
			<Card class="w-full max-w-2xl border-destructive">
				<CardHeader>
					<div class="flex items-center gap-3">
						<AlertCircle class="h-8 w-8 text-destructive" />
						<div>
							<CardTitle class="text-2xl">Something went wrong</CardTitle>
							<CardDescription>The application encountered an unexpected error</CardDescription>
						</div>
					</div>
				</CardHeader>
				<CardContent class="space-y-4">
					<div class="rounded-lg bg-muted p-4">
						<p class="mb-2 font-semibold">Error Message:</p>
						<p class="font-mono text-sm text-destructive">
							{error.message || 'Unknown error occurred'}
						</p>
					</div>

					{#if errorInfo}
						<details class="rounded-lg bg-muted p-4">
							<summary
								class="cursor-pointer font-semibold text-muted-foreground hover:text-foreground"
							>
								Technical Details
							</summary>
							<pre class="mt-3 overflow-x-auto text-xs whitespace-pre-wrap">{errorInfo}</pre>
						</details>
					{/if}

					<div class="flex gap-3 pt-4">
						<Button onclick={reload} class="gap-2">
							<RefreshCw class="h-4 w-4" />
							Reload Page
						</Button>
						<Button onclick={goHome} variant="outline" class="gap-2">
							<Home class="h-4 w-4" />
							Go Home
						</Button>
					</div>

					<p class="text-sm text-muted-foreground">
						This error has been logged and reported. If the problem persists, please try clearing
						your browser cache or contact support.
					</p>
				</CardContent>
			</Card>
		</div>
	{/if}
{:else}
	{@render children?.()}
{/if}
