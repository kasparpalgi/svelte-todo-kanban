/** @file src/lib/api/ownWrites.ts */
// This tab's own card writes, as steps of the board's fingerprint (#291). The push after a
// write reaches the tab that made it too, and it answered by downloading the whole board
// again. When its own writes lead from the fingerprint it knows to the one the poll
// brings, the board on screen is already right; anybody else's write breaks the chain.
import type { Stamped } from '$lib/server/ops/op';

const MAX_STEPS = 200;

/** `<board id> <from>` → to. */
const steps = new Map<string, string>();

export function noteOwnWrite(stamped: Stamped) {
	for (const [boardId, { from, to }] of Object.entries(stamped)) {
		steps.set(`${boardId} ${from}`, to);
	}
	for (const key of steps.keys()) {
		if (steps.size <= MAX_STEPS) break;
		steps.delete(key);
	}
}

/** Whether own writes alone took the board from one fingerprint to the other. */
export function onlyOwnWrites(boardId: string, from: string, to: string): boolean {
	let at: string | undefined = from;
	for (let i = 0; at !== undefined && i <= MAX_STEPS; i++) {
		if (at === to) return true;
		at = steps.get(`${boardId} ${at}`);
	}
	return false;
}
