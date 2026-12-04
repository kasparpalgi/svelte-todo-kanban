/** @file src/lib/server/ops/expenses.ts */
// Shared expenses on a board (Splitwise-style). The board's owner and members, viewers
// included, see and add them; public visitors don't. Only the payer deletes one (soft).
import { z } from 'zod';

import { defineOp } from './op';

const money = z.number().positive().max(1e9);

export const getExpenses = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid().optional() })
});

export const createExpense = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid(),
		amount: money,
		paidBy: z.guid(),
		description: z.string().max(500).nullable().optional(),
		splits: z
			.array(z.object({ user_id: z.guid(), amount: z.number().min(0) }))
			.min(1)
			.max(100)
	})
});

export const deleteExpense = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
