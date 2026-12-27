/** @file src/lib/server/taskSync/rewrite.ts */
// A queued card's new text into its -TODO file; `updateTodo` runs this in `waitUntil`.
import { getGithubToken, githubRequest } from '$lib/server/github';
import { githubCard, ownEmail } from '$lib/server/github/routeCards';
import { withPin } from '$lib/utils/agentMachine';
import { buildDraftFile } from '$lib/server/taskfile';
import { withComments } from '$lib/server/cardThread';
import type { UserCtx } from '$lib/server/ops/op';
import { serverLog } from '$lib/server/log';

export async function rewriteTaskFile(ctx: UserCtx, todoId: string) {
	const todo = withPin(await githubCard(ctx, todoId), await ownEmail(ctx));

	if (!todo?.task_file_path) return { skipped: 'no task file path' };

	const board = todo?.list?.board;
	if (!board?.github) return { skipped: 'board not connected to a repo' };

	const gh = typeof board.github === 'string' ? JSON.parse(board.github) : board.github;
	const repo = `${gh.owner}/${gh.repo}`;

	try {
		const token = await getGithubToken(ctx, ctx.userId);
		if (!token) throw new Error('GitHub not connected. Reconnect it in settings.');

		// GET current file SHA
		const fileInfo = await githubRequest<{ sha: string }>(
			`/repos/${repo}/contents/${todo.task_file_path}`,
			token
		);

		// The rewrite keeps the card's comments, or an edit would drop the rework feedback.
		const body = withComments(buildDraftFile(todo), todo.comments);
		const bytes = new TextEncoder().encode(body);
		let binary = '';
		for (const b of bytes) binary += String.fromCharCode(b);
		const content = btoa(binary);

		await githubRequest(`/repos/${repo}/contents/${todo.task_file_path}`, token, {
			method: 'PUT',
			body: JSON.stringify({
				message: `docs(todo): update ${todo.task_file_path}`,
				content,
				sha: fileInfo.sha
			})
		});

		return { success: true, path: todo.task_file_path };
	} catch (err: any) {
		serverLog.warn('TaskFile', 'Failed to update task file', { repo, error: err.message });
		return { success: false, message: err.message };
	}
}
