/** @file src/lib/server/sentry.ts */
// The Worker side of Sentry (#279). Imported lazily: by hooks.server.ts only with a DSN, and
// by serverLog.error, where capturing without an initialised SDK does nothing.
import { captureException, captureMessage, initCloudflareSentryHandle } from '@sentry/sveltekit';
import { sentryOptions } from '$lib/sentry';

/** Starts the SDK for each request; `sentryHandle()` is left out (it only adds tracing). */
export const sentryHandle = (dsn: string) => initCloudflareSentryHandle(sentryOptions(dsn));

/** Over D1's daily free limit every query fails: one issue, not one per query (#291). */
const overD1Limit = (error: Error) => /exceeded D1's free tier/.test(`${error} ${error.cause}`);

/** An error with its stack when `data` is or holds one, otherwise the message. */
export function capture(component: string, message: string, data?: unknown) {
	const tags = { component };
	const error = data instanceof Error ? data : (data as { error?: unknown } | null)?.error;
	if (error instanceof Error) {
		const fingerprint = overD1Limit(error) ? ['d1-daily-limit'] : undefined;
		captureException(error, { tags, fingerprint, extra: { message, data } });
		return;
	}
	// Without a fingerprint Sentry groups by stack, which is always this function: unrelated
	// failures all landed in one issue (#291).
	const fingerprint = [component, message];
	captureMessage(`[${component}] ${message}`, {
		level: 'error',
		tags,
		fingerprint,
		extra: { data }
	});
}
