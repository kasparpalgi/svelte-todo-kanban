/** @file src/lib/stores/__tests__/loggingReport.test.ts */
// Warnings and errors go to Sentry (#279), capped per tab so a client bug in a loop
// cannot flood it (the cap once protected the D1 logs table, #227).
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { reportLog } from '$lib/sentry';
import { loggingStore } from '../logging.svelte';

vi.mock('$lib/sentry', () => ({ reportLog: vi.fn() }));

vi.mock('$app/environment', () => ({ browser: true, dev: false, building: false, version: '1' }));

vi.mock('$lib/config/logging', () => ({
	LOGGING_CONFIG: {
		rateLimitWindow: 60_000,
		rateLimitMax: 1000,
		sampling: { enabled: false, defaultRate: 1, componentRates: {} },
		performance: { slowOperationThreshold: 1000, maxSlowOperationsTracked: 50 },
		maxInMemoryLogs: 1000
	}
}));

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const reported = async () => {
	await new Promise((resolve) => setTimeout(resolve, 10));
	return vi.mocked(reportLog).mock.calls.map(([entry]) => entry.message);
};

describe('loggingStore → Sentry', () => {
	// Only the clock, faked once so it never steps back: the reporter is a dynamic import.
	beforeAll(() => vi.useFakeTimers({ toFake: ['Date'] }));
	afterAll(() => vi.useRealTimers());

	beforeEach(() => {
		vi.mocked(reportLog).mockReset();
		vi.stubGlobal('window', { location: { href: 'https://www.todzz.eu/en/test' } });
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		later(60 * 60 * 1000); // a fresh hour for each test
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('reports warnings and errors with the raw data, keeps info local', async () => {
		const error = new Error('boom');
		loggingStore.info('ReportTest', 'just info');
		loggingStore.error('ReportTest', 'failed', { error });

		expect(await reported()).toEqual(['failed']);
		const [entry, raw] = vi.mocked(reportLog).mock.calls[0];
		expect(entry).toMatchObject({ level: 'error', component: 'ReportTest' });
		expect(raw).toEqual({ error });
	});

	it('reports the same message at most once a minute', async () => {
		for (let i = 0; i < 20; i++) loggingStore.error('LoopTest', 'same thing');
		expect(await reported()).toHaveLength(1);

		later(60_000);
		loggingStore.error('LoopTest', 'same thing');
		expect(await reported()).toHaveLength(2);
		expect(loggingStore.logs.filter((l) => l.component === 'LoopTest')).toHaveLength(21);
	});

	it('reports at most 100 logs an hour per tab', async () => {
		for (let i = 0; i < 150; i++) loggingStore.warn('FloodTest', `message ${i}`);
		expect(await reported()).toHaveLength(100);

		later(60 * 60 * 1000);
		loggingStore.warn('FloodTest', 'next hour');
		expect(await reported()).toHaveLength(101);
	});
});
