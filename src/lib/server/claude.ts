/** @file src/lib/server/claude.ts */
// Claude Code on Karel's subscription through claude-gateway (#292): server repo,
// Karel/claude-gateway/README.md. Opus 5.6 / medium, with the board's repo to read. It is the
// admin's own subscription, so `completeAi` offers it to the admin accounts only.
import { env } from '$env/dynamic/private';

const URL = 'https://ask.servicehost.io/v1/run';
/** The gateway stops at 90 s and Cloudflare at 100 s. */
const TIMEOUT_MS = 95_000;

export type ClaudeAnswer = {
	text: string;
	model: string;
	/** The repo Claude could read, or null when it answered without one. */
	repo: string | null;
};

export const hasClaude = () => !!env.CLAUDE_GATEWAY_TOKEN;

export async function askClaude(input: {
	prompt: string;
	system?: string;
	repo?: string | null;
}): Promise<ClaudeAnswer> {
	const res = await fetch(URL, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${env.CLAUDE_GATEWAY_TOKEN}`,
			'Content-Type': 'application/json',
			// Cloudflare refuses a request without one.
			'User-Agent': 'todzz/1.0'
		},
		body: JSON.stringify({
			prompt: input.prompt,
			system: input.system,
			repo: input.repo ?? undefined,
			model: 'claude-opus-5-6',
			effort: 'medium'
		}),
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	const body = (await res.json().catch(() => null)) as (ClaudeAnswer & { error?: string }) | null;
	if (!res.ok || !body?.text) throw new Error(`Claude ${res.status} ${body?.error ?? ''}`.trim());
	return body;
}
