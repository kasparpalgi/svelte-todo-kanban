/** @file src/lib/server/ops/__tests__/helpers.test.ts */
// The pure parts of the ops: what the input schemas refuse, what settings a save keeps,
// what the activity feed logs. What the D1 versions do is tested in ../d1/__tests__.
import { describe, it, expect } from 'vitest';
import { cardActivity } from '../cardActivity';
import { updateBoard } from '../boards';
import { createLog } from '../logs';
import { updateTodo } from '../todos';
import { mergeSettings, redact, updateMe } from '../users';

const ID = '11111111-1111-4111-8111-111111111111';

describe('input schemas', () => {
	it('refuse board and card fields the app never sets (e.g. a new owner)', () => {
		expect(updateBoard.input.safeParse({ id: ID, set: { user_id: 'me' } }).success).toBe(false);
		expect(updateTodo.input.safeParse({ id: ID, set: { user_id: 'me' } }).success).toBe(false);
	});

	it('updateMe refuses email and plan columns', () => {
		expect(() => updateMe.input.parse({ set: { email: 'x@y.z' } })).toThrow();
		expect(() => updateMe.input.parse({ set: { plan: 'pro' } })).toThrow();
	});

	it('createLog cuts long text but refuses empty and oversized batches', () => {
		const log = { level: 'info', component: 'c', message: 'm' };
		const cut = createLog.input.parse({ logs: [{ ...log, message: 'x'.repeat(5_000) }] });
		expect(cut.logs[0].message).toHaveLength(2_000);
		expect(createLog.input.safeParse({ logs: [] }).success).toBe(false);
		expect(createLog.input.safeParse({ logs: Array(51).fill(log) }).success).toBe(false);
	});
});

describe('users', () => {
	const stored = {
		lastBoardAlias: 'old',
		tokens: { github: { encrypted: 'cipher', username: 'kp' }, groq: { api_key: 'g1' } }
	};

	it('a settings save keeps the stored GitHub token, whatever the browser sends', () => {
		const merged = mergeSettings(stored, { lastBoardAlias: 'new', tokens: {} });
		expect(merged).toEqual({
			lastBoardAlias: 'new',
			tokens: { github: { encrypted: 'cipher', username: 'kp' } }
		});
		const forged = mergeSettings(stored, { tokens: { github: { encrypted: true } } });
		expect(forged.tokens?.github).toEqual({ encrypted: 'cipher', username: 'kp' });
	});

	it('the browser manages its own Groq key', () => {
		const merged = mergeSettings(stored, { tokens: { groq: { api_key: 'g2' } } });
		expect(merged.tokens).toMatchObject({ groq: { api_key: 'g2' } });
	});

	it('never sends the ciphertext to the browser', () => {
		const shown = redact({ settings: stored });
		expect(shown.settings.tokens).toEqual({
			github: { encrypted: true, username: 'kp' },
			groq: { api_key: 'g1' }
		});
	});
});

describe('cardActivity', () => {
	const old = { title: 'A', priority: null, list: { name: 'Todo' }, list_id: 'l1' } as never;

	it('logs nothing for a change that changes nothing', () => {
		expect(cardActivity(old, { title: 'A' })).toBeNull();
		expect(cardActivity(old, { sort_order: 1 } as never)).toBeNull();
	});

	it('logs completion first, then the other fields in order', () => {
		expect(cardActivity(old, { completed_at: 'now', title: 'B' })?.action_type).toBe('completed');
		expect(cardActivity(old, { title: 'B', content: 'x' })?.action_type).toBe('title_changed');
		expect(cardActivity(old, { priority: 'high' })).toMatchObject({
			old_value: 'none',
			new_value: 'high'
		});
	});
});
