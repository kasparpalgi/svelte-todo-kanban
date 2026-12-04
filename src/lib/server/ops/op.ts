/** @file src/lib/server/ops/op.ts */
// One server operation behind POST /api/data/<op>. Every op reaches the database only
// through the ctx's `d1`; the op's D1 version (ops/d1) is what runs (#226, #233, #235).
import type { z } from 'zod';
import type { TypedDocumentString } from '$lib/graphql/generated/graphql';
import type { D1 } from '$lib/server/db';
import type { Live } from '$lib/server/live/publish';

/** The removed Hasura client (#235). The old `run` bodies still call it, only so their
 * return types keep typing the D1 versions until they go too; calling it throws. */
export type Db = <R, V>(query: TypedDocumentString<R, V>, variables?: V) => Promise<R>;

/** `live` tells open tabs about a write (#278); absent where there is no HUB binding. */
export type Ctx = { userId: string | null; db: Db; d1: D1; live?: Live };
export type UserCtx = Ctx & { userId: string };

type Auth = 'user' | 'public';

export type Op<S extends z.ZodType = z.ZodType, R = unknown, A extends Auth = Auth> = {
	input: S;
	auth: A;
	// Method syntax on purpose: the endpoint calls any op through the wide `Op` type.
	run(ctx: A extends 'user' ? UserCtx : Ctx, input: z.output<S>): Promise<R>;
};

export function defineOp<S extends z.ZodType, R, A extends Auth>(op: Op<S, R, A>) {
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
