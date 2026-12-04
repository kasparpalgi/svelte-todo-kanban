/** @file src/lib/server/ops/cardExtras.ts */
// A card's labels and images. Owners and editors change them; each op returns the
// updated card, so the browser needs no second fetch (#229).
import { z } from 'zod';

import { defineOp } from './op';

const labelInput = z.object({ todoId: z.guid(), labelId: z.guid() });

export const addTodoLabel = defineOp({
	auth: 'user',
	input: labelInput
});

export const removeTodoLabel = defineOp({
	auth: 'user',
	input: labelInput
});

/** Records an image the upload endpoint already stored. */
export const createUpload = defineOp({
	auth: 'user',
	input: z.object({ todoId: z.guid(), url: z.url({ protocol: /^https?$/ }).max(2000) })
});

export const deleteUpload = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
