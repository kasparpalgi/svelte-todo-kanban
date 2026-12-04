/** @file src/lib/server/ops/logs.ts */
import { z } from 'zod';

import { defineOp } from './op';

// Cut, don't reject: a long stack trace must not cost the whole batch.
const text = (max: number) => z.string().transform((s) => s.slice(0, max));
const level = z.enum(['debug', 'info', 'warn', 'error']);
const isoDate = z.iso.datetime({ offset: true });

const logInput = z.object({
	timestamp: isoDate.optional(),
	level,
	component: text(100),
	message: text(2_000),
	data: text(20_000).nullish(),
	session_id: text(64).nullish(),
	user_agent: text(500).nullish(),
	url: text(2_000).nullish()
});

/** Saves a batch of the signed-in user's client logs. */
export const createLog = defineOp({
	auth: 'user',
	input: z.object({ logs: z.array(logInput).min(1).max(50) })
});

/** The signed-in user's own logs, newest first, in the shape GET_LOGS returns. */
export const getLogs = defineOp({
	auth: 'user',
	input: z.object({
		level: level.optional(),
		component: z.string().max(100).optional(),
		search: z.string().max(200).optional(),
		from: isoDate.optional(),
		to: isoDate.optional(),
		limit: z.number().int().min(1).max(200).default(50),
		offset: z.number().int().min(0).default(0)
	})
});
