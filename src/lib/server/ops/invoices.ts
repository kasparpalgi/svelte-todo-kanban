/** @file src/lib/server/ops/invoices.ts */
// A user's invoices, billed from the hours on a board's cards. Only the author sees and
// changes an invoice; the totals are computed here from the cards, not sent by the browser.
import { z } from 'zod';

import { defineOp } from './op';

const date = z.iso.date();

export const getInvoices = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid().optional() })
});

export const getTodosForInvoicing = defineOp({
	auth: 'user',
	input: z.object({ boardId: z.guid(), listIds: z.array(z.guid()).max(500) })
});

/** How many invoices the caller issued on `today`, for the next invoice number. */
export const countInvoicesIssued = defineOp({
	auth: 'user',
	input: z.object({ today: date })
});

export const createInvoice = defineOp({
	auth: 'user',
	input: z.object({
		boardId: z.guid(),
		listIds: z.array(z.guid()).max(500),
		todoIds: z.array(z.guid()).min(1).max(1000),
		clientId: z.guid(),
		companyId: z.guid().nullable().default(null),
		invoiceNumber: z.string().trim().min(1).max(50),
		issuedDate: date,
		dueDate: date.nullable().default(null),
		currency: z.string().min(1).max(10),
		hourlyRate: z.number().min(0),
		notes: z.string().max(5_000).nullable().default(null),
		customFields: z
			.array(z.object({ label: z.string().max(200), value: z.string().max(1_000) }))
			.max(50)
			.default([])
	})
});

export const updateInvoiceStatus = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid(), status: z.enum(['draft', 'sent', 'paid', 'cancelled']) })
});

export const deleteInvoice = defineOp({
	auth: 'user',
	input: z.object({ id: z.guid() })
});
