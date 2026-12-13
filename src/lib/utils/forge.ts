/** @file src/lib/utils/forge.ts */
// A board's repo is `owner/name` on GitHub, or `host/owner/name` on another git host
// (Gitea). The server cannot reach a host on a private network, so for those the runner
// writes the task files and files the issues; every GitHub route skips them.

/** `owner/name`: a GitHub repo. */
export const isGithubRepo = (full: string | null | undefined) =>
	/^[\w.-]+\/[\w.-]+$/.test(full ?? '');

/** `host/owner/name`: a repo on another host. */
export const isHostedRepo = (full: string | null | undefined) =>
	/^[\w-]+(\.[\w-]+)+\/[\w.-]+\/[\w.-]+$/.test(full ?? '');

/** A pasted repo URL (`https://host/owner/name(.git)`) → `host/owner/name`; null otherwise. */
export function hostedRepo(input: string): string | null {
	const m = /^(?:https?:\/\/)?([\w-]+(?:\.[\w-]+)+)\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(
		input.trim()
	);
	return m ? `${m[1].toLowerCase()}/${m[2]}/${m[3]}` : null;
}

/** The web page of a file on the repo's default branch. */
export function fileUrl(full: string, path: string): string {
	return isHostedRepo(full)
		? `https://${full}/src/branch/main/${path}`
		: `https://github.com/${full}/blob/main/${path}`;
}

/** The board's `github` JSON when it names a GitHub repo; null for a hosted one, or none. */
export function githubOnly<T>(github: T): T | null {
	if (!github) return null;
	try {
		const g = typeof github === 'string' ? JSON.parse(github) : github;
		return g?.host ? null : github;
	} catch {
		return null;
	}
}
