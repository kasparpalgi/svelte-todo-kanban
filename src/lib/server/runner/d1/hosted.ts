/** @file src/lib/server/runner/d1/hosted.ts */
// hostedCards on D1: the same task file writeTaskFile builds, handed to the runner, and
// each issue's card comments, which the runner mirrors to and from Gitea (klarity-claude-kit#50).
import { and, asc, eq, isNull } from 'drizzle-orm';
import { boards, comments, lists, todos } from '$lib/server/db/schema';
import { sameText } from '$lib/server/ops/d1/sql';
import { isNote, withComments } from '$lib/server/cardThread';
import { buildTaskFile, camelName, toText } from '$lib/server/taskfile';
import type { RunnerD1Run } from './types';

export const hostedCards: RunnerD1Run<'hostedCards'> = async ({ d1 }, { repo }) => {
	const board = await d1.query.boards.findFirst({
		where: sameText(boards.github_repo, repo),
		columns: { id: true, user_id: true, settings: true },
		with: { lists: { columns: { id: true, name: true }, orderBy: [asc(lists.sort_order)] } }
	});
	if (!board) return null;
	const agentList = (board.settings as { agent_list_id?: string })?.agent_list_id ?? null;
	const rows = await d1
		.select({
			id: todos.id,
			title: todos.title,
			content: todos.content,
			list_id: todos.list_id,
			task_file_path: todos.task_file_path,
			github_issue_number: todos.github_issue_number,
			github_url: todos.github_url,
			agent_model: todos.agent_model,
			agent_effort: todos.agent_effort,
			agent_machine: todos.agent_machine,
			agent_plan_first: todos.agent_plan_first,
			agent_sessions: todos.agent_sessions
		})
		.from(todos)
		.innerJoin(lists, eq(lists.id, todos.list_id))
		.where(and(eq(lists.board_id, board.id), isNull(todos.completed_at)))
		.orderBy(asc(todos.created_at), asc(todos.id));
	const cards = [];
	for (const card of rows) {
		const queued = card.list_id === agentList;
		const thread =
			queued || card.github_issue_number
				? await d1.query.comments.findMany({
						where: eq(comments.todo_id, card.id),
						orderBy: [asc(comments.created_at), asc(comments.id)],
						columns: { id: true, content: true, created_at: true, github_comment_id: true },
						with: { user: { columns: { name: true, username: true } } }
					})
				: [];
		cards.push({
			id: card.id,
			title: card.title,
			text: toText(card.content),
			list_id: card.list_id,
			task_file_path: card.task_file_path,
			github_issue_number: card.github_issue_number,
			github_url: card.github_url,
			agent_machine: card.agent_machine,
			slug: camelName(card.title),
			body: queued ? withComments(buildTaskFile(card), thread) : null,
			comments: card.github_issue_number
				? thread
						.filter((c) => !isNote(c.content))
						.map(({ id, content, github_comment_id }) => ({ id, content, github_comment_id }))
				: []
		});
	}
	return { lists: board.lists, agentList, userId: board.user_id, cards };
};
