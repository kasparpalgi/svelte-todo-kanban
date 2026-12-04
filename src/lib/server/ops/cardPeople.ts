/** @file src/lib/server/ops/cardPeople.ts */
// Who is on a card: assignees and subscribers. Owners and editors change both; the
// person added must be on the board. Each op returns the updated card (#229).
import { z } from 'zod';

import { defineOp } from './op';

const input = z.object({ todoId: z.guid(), userId: z.guid() });

/** Adds an assignee; the first one becomes the primary (`assigned_to`). They get notified. */
export const assignUser = defineOp({
	auth: 'user',
	input
});

/** Removes an assignee; when it was the primary, the next one (or nobody) takes over. */
export const unassignUser = defineOp({
	auth: 'user',
	input
});

export const subscribeToTodo = defineOp({
	auth: 'user',
	input
});

export const unsubscribeFromTodo = defineOp({
	auth: 'user',
	input
});
