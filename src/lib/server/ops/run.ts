/** @file src/lib/server/ops/run.ts */
// Runs an op's D1 version (#233).
import type { z } from 'zod';
import { d1 } from '$lib/server/db';
import { livePublisher } from '$lib/server/live/publish';
import { d1Loaders } from './d1';
import type { OpName, Ops } from './index';
import { OpError, type Ctx, type UserCtx } from './op';
import type { Results } from './results';

export function opCtx(userId: string, platform: App.Platform | undefined): UserCtx;
export function opCtx(userId: string | null, platform: App.Platform | undefined): Ctx;
export function opCtx(userId: string | null, platform: App.Platform | undefined): Ctx {
	const binding = platform?.env?.DB;
	if (!binding) throw new Error('The D1 binding DB is missing');
	const worker = platform?.ctx;
	const defer = worker && ((work: Promise<unknown>) => worker.waitUntil(work));
	return { userId, d1: d1(binding), live: livePublisher(platform), defer };
}

/** The op's D1 run. Input must already be parsed by `op.input`. */
export async function runOp(name: OpName, ctx: Ctx, input: unknown): Promise<unknown> {
	const load = d1Loaders[name as keyof typeof d1Loaders];
	if (!load) throw new OpError(501, `${name} has no D1 version`);
	return ((await load()) as (c: Ctx, i: unknown) => Promise<unknown>)(ctx, input);
}

/** `runOp` typed for server code calling one op by name (#258). */
export const callOp = <K extends OpName>(name: K, ctx: Ctx, input: z.output<Ops[K]['input']>) =>
	runOp(name, ctx, input) as Promise<Results[K]>;
