/** @file src/lib/server/ops/money.ts */
// A user's invoice clients and invoice companies (who an invoice is from). Only the
// owner sees them; every query is scoped by `user_id` (#230).
import { z } from 'zod';

import { defineOp } from './op';
import { byId, text } from './rows';

const client = z
	.object({
		name: z.string().trim().min(1).max(200),
		company_name: text(200),
		email: text(320),
		phone: text(50),
		address: text(1_000),
		vat_number: text(50),
		currency: z.string().max(10).optional(),
		default_rate: z.number().min(0).nullable().optional(),
		linked_user_id: z.guid().nullable().optional(),
		notes: text(5_000)
	})
	.strict();

export const getClients = defineOp({
	auth: 'user',
	input: z.object({})
});

export const createClient = defineOp({
	auth: 'user',
	input: client
});

export const updateClient = defineOp({
	auth: 'user',
	input: byId.extend({ set: client.partial() })
});

export const deleteClient = defineOp({
	auth: 'user',
	input: byId
});

// ---- Invoice companies (who the invoice is from)

const company = z
	.object({
		name: z.string().trim().min(1).max(200),
		address: text(1_000),
		vat_number: text(50),
		// NOT NULL in Postgres and D1: null is a 400, not a 500.
		vat_rate: z.number().min(0).max(100).optional(),
		iban: text(50),
		swift: text(20),
		is_default: z.boolean().optional()
	})
	.strict();

export const getInvoiceCompanies = defineOp({
	auth: 'user',
	input: z.object({})
});

export const createInvoiceCompany = defineOp({
	auth: 'user',
	input: company
});

export const updateInvoiceCompany = defineOp({
	auth: 'user',
	input: byId.extend({ set: company.partial() })
});

export const deleteInvoiceCompany = defineOp({
	auth: 'user',
	input: byId
});
