/** @file src/lib/api/call.ts */
// The browser's way to the data API: call('getBoards', {}) posts to
// /api/data/getBoards with the session cookie. Types come from the server registry.
import type { z } from 'zod';
import type { Ops, OpName } from '$lib/server/ops';
import type { Results } from '$lib/server/ops/results';
import { noteOwnWrite } from './ownWrites';

export type OpInput<K extends OpName> = z.input<Ops[K]['input']>;
export type OpOutput<K extends OpName> = Results[K];

/** Same error request() throws when signed out, so callers drop the work the same way. */
function authenticationError() {
	const error = new Error('Authentication required');
	error.name = 'AuthenticationError';
	return error;
}

const RETRY_MS = 1000;

/** Ops whose answer is the whole card, which the store shows: no reload needed after them. */
const SHOWN = new Set<OpName>(['createTodo', 'updateTodo']);

/** Safe to send twice: reads, and an update that sets the same values again. */
const repeatable = (op: OpName) => op.startsWith('get') || op === 'updateTodo';

function post(op: OpName, input: unknown) {
	return fetch(`/api/data/${op}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(input)
	});
}

export async function call<K extends OpName>(op: K, input: OpInput<K>): Promise<OpOutput<K>> {
	let response = await post(op, input);
	// Cloudflare's own 503: the Worker was stopped for its CPU limit (error 1102).
	if (response.status === 503 && repeatable(op)) {
		await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
		response = await post(op, input);
	}
	if (response.status === 401) throw authenticationError();

	const body = await response.json().catch(() => ({}));
	if (!response.ok) {
		// A stopped Worker cannot report itself, so the browser does. An `error` in the body
		// means our route answered, and it has reported the failure with its stack (#291).
		if (response.status >= 500 && !body.error) {
			const message = `${op} failed (${response.status})`;
			void import('$lib/stores/logging.svelte')
				.then(({ loggingStore }) => loggingStore.error('api/call', message))
				.catch(() => {});
		}
		throw Object.assign(new Error(body.error || `${op} failed (${response.status})`), {
			status: response.status
		});
	}
	if (body.stamped && SHOWN.has(op)) noteOwnWrite(body.stamped);
	return body.data;
}
