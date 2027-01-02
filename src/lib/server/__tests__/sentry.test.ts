// What the Worker sends to Sentry, and how it is grouped (#291).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captureException, captureMessage } from '@sentry/sveltekit';
import { capture } from '../sentry';

vi.mock('@sentry/sveltekit', () => ({
	captureException: vi.fn(),
	captureMessage: vi.fn(),
	initCloudflareSentryHandle: vi.fn()
}));
vi.mock('$lib/sentry', () => ({ sentryOptions: vi.fn() }));

describe('capture', () => {
	beforeEach(() => vi.clearAllMocks());

	it('groups messages by what they say', () => {
		capture('ai', 'OpenAI answered 401', { code: 'invalid_api_key' });
		expect(captureMessage).toHaveBeenCalledWith(
			'[ai] OpenAI answered 401',
			expect.objectContaining({ fingerprint: ['ai', 'OpenAI answered 401'] })
		);
	});

	it('sends the Error itself, also when it is a field of the data', () => {
		const error = new Error('boom');
		capture('api/runner', 'cards failed', error);
		capture('ai', 'Claude on Karel failed', { error });
		expect(vi.mocked(captureException).mock.calls.map(([sent]) => sent)).toEqual([error, error]);
		expect(captureException).toHaveBeenCalledWith(
			error,
			expect.objectContaining({ fingerprint: undefined })
		);
	});

	it('makes one issue of every query that fails over the D1 daily limit', () => {
		const cause = new Error(
			"D1_ERROR: Your account has exceeded D1's free tier daily row read limit."
		);
		capture('api/data', 'poll failed', new Error('Failed query: select 1', { cause }));
		capture('api/runner', 'cards failed', cause);
		for (const [, context] of vi.mocked(captureException).mock.calls) {
			expect(context).toMatchObject({ fingerprint: ['d1-daily-limit'] });
		}
		expect(captureException).toHaveBeenCalledTimes(2);
	});
});
