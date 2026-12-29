/** @file src/lib/server/__tests__/ai.test.ts */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env: Record<string, string | undefined> = {};
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$lib/server/ops/run', () => ({ opCtx: (userId: string) => ({ userId }) }));
const githubCard = vi.fn();
vi.mock('$lib/server/github/routeCards', () => ({
	githubCard: (...a: unknown[]) => githubCard(...a)
}));
const resolveOpenAiKey = vi.fn();
vi.mock('$lib/server/aiKey', () => ({ resolveOpenAiKey: () => resolveOpenAiKey() }));
vi.mock('$lib/utils/aiCostUtils', () => ({ calculateCost: async () => '0.001' }));

const { completeAi } = await import('../ai');

const caller = (email: string) => ({
	locals: { auth: async () => ({ user: { id: 'u1', email } }) },
	platform: undefined
});
const answers = (status: number, body: unknown) => {
	const fetch = vi.fn(
		async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status })
	);
	vi.stubGlobal('fetch', fetch);
	return fetch;
};
const sent = (fetch: ReturnType<typeof answers>) => ({
	url: fetch.mock.calls[0][0],
	headers: fetch.mock.calls[0][1].headers as Record<string, string>,
	body: JSON.parse(String(fetch.mock.calls[0][1].body))
});

beforeEach(() => {
	Object.assign(env, { ADMIN_EMAILS: 'boss@x.test', CLAUDE_GATEWAY_TOKEN: 'secret' });
	githubCard.mockReset().mockResolvedValue({ list: { board: { repo: 'o/r' } } });
	resolveOpenAiKey.mockReset().mockResolvedValue({ apiKey: 'sk' });
});
afterEach(() => vi.unstubAllGlobals());

describe('completeAi', () => {
	it("asks Claude for the admin, with the card's repo", async () => {
		const fetch = answers(200, { text: 'Plan', model: 'claude-opus-5-6', repo: 'o/r' });
		const { answer } = await completeAi(caller('Boss@x.test'), {
			prompt: 'p',
			maxTokens: 1,
			todoId: 't1'
		});
		expect(answer?.text).toBe('Plan');
		const { url, headers, body } = sent(fetch);
		expect(url).toBe('https://ask.servicehost.io/v1/run');
		expect(headers.Authorization).toBe('Bearer secret');
		expect(body).toMatchObject({ repo: 'o/r', model: 'claude-opus-5-6', effort: 'medium' });
		expect(githubCard).toHaveBeenCalledWith({ userId: 'u1' }, 't1');
		expect(resolveOpenAiKey).not.toHaveBeenCalled();
	});

	it('sends no repo for a card the caller cannot read, or without a card', async () => {
		githubCard.mockResolvedValue(null);
		for (const todoId of ['t1', undefined]) {
			const fetch = answers(200, { text: 'x', model: 'm', repo: null });
			await completeAi(caller('boss@x.test'), { prompt: 'p', maxTokens: 1, todoId });
			expect(sent(fetch).body).not.toHaveProperty('repo');
		}
	});

	it('never lets anyone else onto the subscription', async () => {
		const fetch = answers(200, { choices: [{ message: { content: 'Hi' } }] });
		const { answer } = await completeAi(caller('ann@x.test'), {
			prompt: 'p',
			maxTokens: 5,
			todoId: 't1',
			model: 'nonsense'
		});
		expect(answer?.text).toBe('Hi');
		expect(sent(fetch).url).toContain('api.openai.com');
		expect(sent(fetch).body).toMatchObject({ model: 'gpt-5-mini', max_completion_tokens: 5 });
	});

	it('uses OpenAI for the admin too while the gateway token is unset', async () => {
		delete env.CLAUDE_GATEWAY_TOKEN;
		const fetch = answers(200, { choices: [{ message: { content: 'Hi' } }] });
		await completeAi(caller('boss@x.test'), { prompt: 'p', maxTokens: 5 });
		expect(sent(fetch).url).toContain('api.openai.com');
	});

	it('answers 502 with the reason when either service fails', async () => {
		answers(429, { error: 'busy' });
		const claude = await completeAi(caller('boss@x.test'), { prompt: 'p', maxTokens: 1 });
		expect(claude.errorResponse?.status).toBe(502);
		answers(401, { error: { code: 'invalid_api_key' } });
		const openai = await completeAi(caller('ann@x.test'), { prompt: 'p', maxTokens: 1 });
		expect(openai.errorResponse?.status).toBe(502);
		expect(await openai.errorResponse?.json()).toEqual({
			error: 'AI service error (OpenAI 401 invalid_api_key)'
		});
	});
});
