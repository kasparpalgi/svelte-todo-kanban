/** @file src/lib/server/runner/cards.ts */
// The runner's boards and cards (#231): find a repo's board, file, claim, move and drop
// the cards its task files stand for. Admin rights: the runner token is the caller.
import { z } from 'zod';

import { defineOp } from '$lib/server/ops/op';

const id = z.guid();
const path = z.string().min(1).max(500);
const machine = z.string().min(1).max(200);

/** The board whose `github` names this repo, with its lists; null when none does. */
export const board = defineOp({
	auth: 'public',
	input: z.object({ repo: z.string().min(1).max(200) })
});

/** Every board connected to a repo, archived ones too (offboard needs those). */
export const boards = defineOp({
	auth: 'public',
	input: z.object({})
});

export const setBoardGithub = defineOp({
	auth: 'public',
	input: z.object({ id, github: z.string().min(2).max(5_000) })
});

/** Cards by id or by task file path, oldest first: the first one filed is the lock. */
export const cards = defineOp({
	auth: 'public',
	input: z
		.object({ ids: z.array(id).max(500), paths: z.array(path).max(500) })
		.partial()
		.refine((i) => !i.ids !== !i.paths, 'ids or paths')
});

export const createCard = defineOp({
	auth: 'public',
	input: z.object({
		title: z.string().min(1).max(500),
		content: z.string().max(1_000_000),
		list_id: id,
		user_id: id,
		task_file_path: path
	})
});

export const updateCard = defineOp({
	auth: 'public',
	input: z.object({
		id,
		set: z
			.object({
				list_id: id,
				task_file_path: path,
				content: z.string().max(1_000_000),
				github_issue_number: z.number().int(),
				github_issue_id: z.number().int(),
				github_url: z.string().max(500),
				github_synced_at: z.string().max(40)
			})
			.partial()
			.strict()
	})
});

export const deleteCard = defineOp({
	auth: 'public',
	input: z.object({ id })
});

/** Take the card for `machine` unless another machine holds it. */
export const claimCard = defineOp({
	auth: 'public',
	input: z.object({ id, machine })
});

/** Put the card back on Auto, if `machine` holds it. */
export const releaseCard = defineOp({
	auth: 'public',
	input: z.object({ id, machine })
});
