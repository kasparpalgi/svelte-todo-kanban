/** @file src/lib/sentry.ts */
// Our self-hosted Sentry (#279): org `todzz`, project `todzz-app` on Karel, see the server
// repo's Karel/sentry/README.md. Errors become issues, warnings Sentry logs. The SDK is
// loaded lazily and only with PUBLIC_SENTRY_DSN (wrangler.jsonc vars), so it is never in
// the entry bundle and `vite dev` without the DSN stays quiet.
import { browser, dev } from '$app/environment';
import { env } from '$env/dynamic/public';
import { PUBLIC_APP_ENV } from '$env/static/public';
import { isNetworkError } from '$lib/utils/networkError';

type Sdk = typeof import('./sentryClient');

/** Errors and logs only: no tracing, no replay, nothing that names the person. */
export const sentryOptions = (dsn: string) => ({
	dsn,
	environment: dev ? 'development' : PUBLIC_APP_ENV || 'production',
	sendDefaultPii: false
});

let sdk: Promise<Sdk | null> | undefined;

/** The browser SDK, started on first use; null on the server or without a DSN. */
export function sentry(): Promise<Sdk | null> {
	const dsn = env.PUBLIC_SENTRY_DSN;
	if (!browser || !dsn) return Promise.resolve(null);
	sdk ??= import('./sentryClient')
		.then((Sentry) => {
			Sentry.init({
				...sentryOptions(dsn),
				// A dropped connection is not a bug. A missing chunk of the app can be one (#291).
				beforeSend: (event, { originalException: error }) =>
					isNetworkError(error) && !/imported module/.test(String(error)) ? null : event
			});
			return Sentry;
		})
		.catch(() => null);
	return sdk;
}

type Reported = { level: string; component: string; message: string; data?: unknown };

/** A loggingStore warning as a Sentry log; an error as an issue, with the stack of the
 * Error in `raw` (or its `error` field) when there is one. `data` is the sanitised copy. */
export function reportLog({ level, component, message, data }: Reported, raw?: unknown) {
	void sentry().then((Sentry) => {
		if (!Sentry) return;
		const text = `[${component}] ${message}`;
		if (level !== 'error') return Sentry.logger.warn(text, { component, data: json(data) });
		const error = raw instanceof Error ? raw : (raw as { error?: unknown } | null)?.error;
		const context = { tags: { component }, extra: { message, data } };
		if (error instanceof Error) Sentry.captureException(error, context);
		// Grouped by what it says: by stack, every message would be this one line (#291).
		else {
			const fingerprint = [component, message];
			Sentry.captureMessage(text, { ...context, fingerprint, level: 'error' });
		}
	});
}

function json(data: unknown) {
	try {
		return JSON.stringify(data) ?? '';
	} catch {
		return String(data);
	}
}
