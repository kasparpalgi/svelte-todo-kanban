/** @file src/hooks.client.ts */
import type { ClientInit, HandleClientError } from '@sveltejs/kit';
import { sentry } from '$lib/sentry';

// Starts Sentry (#279) after hydration begins; its own handlers then catch uncaught
// errors and unhandled rejections anywhere in the tab.
export const init: ClientInit = () => {
	void sentry();
};

/** Errors in load and render. 404s are unknown routes, not bugs. */
export const handleError: HandleClientError = ({ error, status }) => {
	console.error('Client error:', error);
	if (status !== 404) void sentry().then((Sentry) => Sentry?.captureException(error));
	return { message: 'An unexpected error occurred' };
};
