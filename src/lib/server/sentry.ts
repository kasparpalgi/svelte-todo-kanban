/** @file src/lib/server/sentry.ts */
// The Worker side of Sentry (#279). Imported lazily: by hooks.server.ts only with a DSN, and
// by serverLog.error, where capturing without an initialised SDK does nothing.
import { captureException, captureMessage, initCloudflareSentryHandle } from '@sentry/sveltekit';
import { sentryOptions } from '$lib/sentry';

/** Starts the SDK for each request; `sentryHandle()` is left out (it only adds tracing). */
export const sentryHandle = (dsn: string) => initCloudflareSentryHandle(sentryOptions(dsn));

/** An error with its stack when `data` is one, otherwise the message with `data` attached. */
export function capture(component: string, message: string, data?: unknown) {
	const tags = { component };
	if (data instanceof Error) captureException(data, { tags, extra: { message } });
	else captureMessage(`[${component}] ${message}`, { level: 'error', tags, extra: { data } });
}
