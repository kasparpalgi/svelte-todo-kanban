/** @file src/lib/server/ops/owned.ts */
// Rows that belong to one user and are seen only by them: short links, push
// subscriptions and Claude usage (#230). Every query is scoped by `user_id`.
import { z } from 'zod';

import { validateAlias } from '$lib/utils/shortcutAlias';
import { defineOp, OpError } from './op';
import { byId } from './rows';

// ---- Short links (todzz.eu/<alias> redirects; the redirect itself is in [lang]/+layout.server.ts)

const alias = z
	.string()
	.trim()
	.refine((a) => validateAlias(a).ok, 'is not a valid alias');
const targetUrl = z.string().trim().min(1).max(2_000);

/** Aliases are unique across all users: say so instead of a 500. On D1 the SQLite
 * message is the `cause` of Drizzle's error. */
export async function uniqueAlias<T>(write: Promise<T>): Promise<T> {
	try {
		return await write;
	} catch (error) {
		const text = `${error} ${(error as { cause?: unknown }).cause}`;
		if (/unique|uniqueness/i.test(text)) throw new OpError(400, 'Alias is already taken');
		throw error;
	}
}

export const getUrlShortcuts = defineOp({
	auth: 'user',
	input: z.object({})
});

export const createUrlShortcut = defineOp({
	auth: 'user',
	input: z.object({ alias, target_url: targetUrl })
});

export const updateUrlShortcut = defineOp({
	auth: 'user',
	input: byId.extend({ set: z.object({ alias, target_url: targetUrl }).partial().strict() })
});

export const deleteUrlShortcut = defineOp({
	auth: 'user',
	input: byId
});

// ---- Web push subscriptions (one per browser endpoint)

const endpoint = z.url().max(2_000);

export const savePushSubscription = defineOp({
	auth: 'user',
	input: z.object({
		endpoint,
		p256dh: z.string().min(1).max(500),
		auth: z.string().min(1).max(500)
	})
});

export const deletePushSubscription = defineOp({
	auth: 'user',
	input: z.object({ endpoint })
});

// ---- Claude usage: the caller's own API-list cost in a period; null for anyone else

export const getClaudeUsageCost = defineOp({
	auth: 'user',
	input: z.object({ userId: z.guid(), from: z.iso.datetime(), to: z.iso.datetime() })
});
