/** @file src/lib/server/ops/d1/types.ts */
// What a D1 version of an op takes and must answer, so the stores get the same JSON (#233).
import type { z } from 'zod';
import type { D1 } from '$lib/server/db';
import type { Ops } from '../index';
import type { Ctx, UserCtx } from '../op';
import type { Results } from '../results';

export type D1Run<K extends keyof Ops> = (
	ctx: (Ops[K]['auth'] extends 'user' ? UserCtx : Ctx) & { d1: D1 },
	input: z.output<Ops[K]['input']>
) => Promise<Results[K]>;

export type D1Runs = { [K in keyof Ops]?: D1Run<K> };
