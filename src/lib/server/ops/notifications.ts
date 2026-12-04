/** @file src/lib/server/ops/notifications.ts */
// The bell: the caller's own notifications only. Nobody creates one from the browser
// any more; the ops that cause them write them (#229).
import { z } from 'zod';

import { defineOp } from './op';

export const getNotifications = defineOp({
	auth: 'user',
	input: z.object({
		limit: z.number().int().min(1).max(200).default(50),
		offset: z.number().int().min(0).default(0)
	})
});

export const markNotificationsRead = defineOp({
	auth: 'user',
	input: z.object({ ids: z.array(z.guid()).min(1).max(500) })
});

export const deleteNotification = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
