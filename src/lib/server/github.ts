/** @file src/lib/server/github.ts */
import type { Ctx } from '$lib/server/ops/op';
import { secretsOf } from '$lib/server/secrets';
import { decryptToken } from '$lib/utils/crypto';

/** The user's decrypted GitHub token; null if not connected. */
export async function getGithubToken(ctx: Ctx, userId: string): Promise<string | null> {
	try {
		const encryptedToken = (await secretsOf(ctx.d1, userId)).github?.encrypted;

		if (!encryptedToken) {
			return null;
		}

		return decryptToken(encryptedToken);
	} catch (error) {
		console.error('[getGithubToken] Error:', error);
		return null;
	}
}

/** GitHub's API answers 403 without one. Node's fetch sent "node"; a Worker's sends none (#254). */
export const GITHUB_USER_AGENT = 'Todzz';

/**
 * Make authenticated GitHub API request
 * @param endpoint - GitHub API endpoint (e.g., '/repos/owner/repo/issues')
 * @param token - GitHub access token
 * @param options - Fetch options
 */
export async function githubRequest<T = any>(
	endpoint: string,
	token: string,
	options: RequestInit = {}
): Promise<T> {
	const url = endpoint.startsWith('http') ? endpoint : `https://api.github.com${endpoint}`;

	const response = await fetch(url, {
		...options,
		headers: {
			Authorization: `token ${token}`,
			Accept: 'application/vnd.github.v3+json',
			'User-Agent': GITHUB_USER_AGENT,
			...options.headers
		}
	});

	if (!response.ok) {
		const error = await response.text();
		throw new Error(`GitHub API error (${response.status}): ${error}`);
	}

	return response.json();
}
