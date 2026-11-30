/** @file src/lib/server/unqueue.ts */
import { json } from '@sveltejs/kit';
import { getGithubToken, githubRequest } from '$lib/server/github';
import { say, setTaskPath } from '$lib/server/github/routeCards';
import type { UserCtx } from '$lib/server/ops/op';
import { commitTree } from '$lib/server/taskdir';
import { serverLog } from '$lib/server/log';

/** `NNN-slug-TODO.md` → `NNN-slug.md`: the draft a queued task file came from. */
const draftPathFor = (todoPath: string) => todoPath.replace(/-TODO\.md$/i, '.md');

type FileInfo = { sha: string; content?: string };

/**
 * Swap the -TODO file for its draft in one commit; null when the file is already gone.
 * `pinned` says whether the file names a machine: a person picked one when it was queued.
 */
async function todoToDraft(repo: string, token: string, todoPath: string, ref: string) {
	let sha: string, content: string | undefined;
	try {
		({ sha, content } = await githubRequest<FileInfo>(
			`/repos/${repo}/contents/${todoPath}`,
			token
		));
	} catch (err: any) {
		if (err.message?.includes('(404)')) return null;
		throw err;
	}
	const draftPath = draftPathFor(todoPath);
	await commitTree(repo, token, `docs(todo): ${draftPath} back to draft${ref}`, [
		{ path: draftPath, mode: '100644', type: 'blob', sha },
		{ path: todoPath, mode: '100644', type: 'blob', sha: null }
	]);
	const text = Buffer.from(content ?? '', 'base64').toString('utf-8');
	return { draftPath, pinned: /^> Machine:/m.test(text) };
}

/**
 * A card dragged out of the agent list takes its file out of the queue. The runner reads
 * only the filename, so a `-TODO.md` left behind still runs (svelte-hasura-boilerplate#51).
 * The draft keeps its `_From Kanban card_` line, which stops the runner's follow-up sweep
 * filing it as a fresh Backlog card; moving the card back renames it to -TODO again.
 *
 * A file without `> Machine:` was queued for any runner, so the card's `agent_machine` is a
 * runner's claim, not a person's pick. It goes in the same step (klarity-claude-kit#23):
 * the runner releases it only when it sees the card leave, and it misses a card it holds no
 * run or worktree for — moving the card back would pin the task to the last claimer.
 */
export async function unqueue(ctx: UserCtx, todo: any, github: unknown) {
	const gh = typeof github === 'string' ? JSON.parse(github) : (github as any);
	const repo = `${gh.owner}/${gh.repo}`;
	const ref = todo.github_issue_number ? ` (#${todo.github_issue_number})` : '';
	try {
		const token = await getGithubToken(ctx, ctx.userId);
		if (!token) throw new Error('GitHub not connected. Reconnect it in settings.');
		const draft = await todoToDraft(repo, token, todo.task_file_path, ref);
		if (!draft) return json({ skipped: 'TODO file is gone' });
		const path = draft.draftPath;
		const claimed = !draft.pinned && todo.agent_machine;
		await setTaskPath(ctx, todo.id, path, claimed ? { agent_machine: null } : {});
		await say(ctx, todo.id, `Task file back to draft: ${path}${ref}`);
		serverLog.info('TaskFile', 'Card left the agent list — task file unqueued', { repo, path });
		return json({ success: true, path });
	} catch (err: any) {
		await say(ctx, todo.id, `Could not unqueue the task file in ${repo}: ${err.message}`);
		serverLog.error('TaskFile', 'Failed to unqueue task file', { repo, error: err.message });
		return json({ success: false, message: err.message });
	}
}
