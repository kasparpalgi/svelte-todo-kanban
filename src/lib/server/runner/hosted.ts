/** @file src/lib/server/runner/hosted.ts */
// A board on a git host the server cannot reach (Gitea on a private network): the runner
// on a machine that can reach it files the issues and writes the task files, from this.
import { z } from 'zod';

import { defineOp } from '$lib/server/ops/op';

/** The board's open cards; an agent-list card carries the task file the server would write. */
export const hostedCards = defineOp({
	auth: 'public',
	input: z.object({ repo: z.string().min(1).max(200) })
});
