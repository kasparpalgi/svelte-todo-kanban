/** @file src/lib/server/ops/poll.ts */
// The one 30 s poll: has the open board changed, and how many notifications are
// unread. The browser compares `board` with the last one and refetches only on a change.
import { z } from 'zod';

import { defineOp } from './op';

export const poll = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid().optional() })
});
