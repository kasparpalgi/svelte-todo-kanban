/** @file src/lib/server/runner/results.ts */
// What each runner op answers (#247); the D1 versions in ./d1 return exactly this.
import type * as G from '$lib/graphql/generated/graphql';

type Row<T> = NonNullable<T>;
type Item<T extends readonly unknown[]> = T[number];

export type RunnerResults = {
	board: Item<G.RunnerBoardQuery['boards']> | null;
	boards: G.RunnerBoardsQuery['boards'];
	setBoardGithub: Row<G.RunnerSetBoardGithubMutation['update_boards_by_pk']>;
	cards: G.RunnerCardsQuery['todos'];
	createCard: Row<G.RunnerCreateCardMutation['insert_todos_one']>;
	updateCard: { updated: boolean };
	deleteCard: { deleted: boolean };
	claimCard: { claimed: boolean };
	releaseCard: { released: boolean };
	comments: G.RunnerCommentsQuery['comments'];
	createComment: Row<G.RunnerCreateCommentMutation['insert_comments_one']>;
	updateComment: Row<G.RunnerUpdateCommentMutation['update_comments_by_pk']>;
	uploads: G.RunnerUploadsQuery['uploads'];
	pricing: G.RunnerPricingQuery['claude_model_pricing'];
	upsertPricing: { affected: number };
	recordUsage: Row<G.RunnerUpsertUsageMutation['insert_claude_usage_one']>;
	usage: G.RunnerUsageQuery['claude_usage'];
	hostedCards: {
		lists: { id: string; name: string }[];
		agentList: string | null;
		cards: {
			id: string;
			title: string;
			text: string;
			list_id: string | null;
			task_file_path: string | null;
			github_issue_number: number | null;
			slug: string;
			/** The task file, for a card in the agent list; null elsewhere. */
			body: string | null;
		}[];
	} | null;
};
