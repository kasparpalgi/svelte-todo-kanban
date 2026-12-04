/** @file src/lib/server/runner/d1/types.ts */
// A runner op on D1 takes the op's input and answers RunnerResults, so the runner gets
// the same JSON as before (#247).
import type { z } from 'zod';
import type { D1 } from '$lib/server/db';
import type { Ctx } from '$lib/server/ops/op';
import type { runnerOps, RunnerOpName } from '../index';
import type { RunnerResults } from '../results';

export type RunnerD1Run<K extends RunnerOpName> = (
	ctx: Ctx & { d1: D1 },
	input: z.output<(typeof runnerOps)[K]['input']>
) => Promise<RunnerResults[K]>;
