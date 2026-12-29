/** @file src/lib/server/ops/op.ts */
// One server operation behind POST /api/data/<op>: its input and who may call it. What it
// does is its D1 version in ops/d1, loaded when called (#226, #233, #235, #272); what it
// answers is typed in ./results.
import type { z } from 'zod';
import type { D1 } from '$lib/server/db';
import type { Live } from '$lib/server/live/publish';

/** `live` tells open tabs about a write (#278); absent where there is no HUB binding.
 * `stamped` is what a write did to each board's fingerprint, for the tab that made it (#291).
 * `defer` runs work after the answer (`waitUntil`), even when the tab that asked is gone. */
export type Ctx = {
	userId: string | null;
	d1: D1;
	live?: Live;
	defer?: (work: Promise<unknown>) => void;
	stamped?: Stamped;
};
/** Board id → its fingerprint (what `poll` answers) before and after the write. */
export type Stamped = Record<string, { from: string; to: string }>;
export type UserCtx = Ctx & { userId: string };

type Auth = 'user' | 'public';

export type Op<S extends z.ZodType = z.ZodType, A extends Auth = Auth> = { input: S; auth: A };

export function defineOp<S extends z.ZodType, A extends Auth>(op: Op<S, A>) {
	return op;
}

/** Thrown by an op to answer with this status and message instead of a 500. */
export class OpError extends Error {
	constructor(
		readonly status: 400 | 403 | 404 | 501,
		message: string
	) {
		super(message);
	}
}
