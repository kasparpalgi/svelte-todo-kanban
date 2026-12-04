/** @file src/lib/server/ops/labels.ts */
// A board's labels. Owners and editors manage them; viewers only see them (#228).
import { z } from 'zod';

import { defineOp } from './op';

const name = z.string().trim().min(1).max(100);
const color = z.string().min(1).max(50);

export const createLabel = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid(), name, color })
});

export const updateLabel = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid(), set: z.object({ name, color }).partial().strict() })
});

export const deleteLabel = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
