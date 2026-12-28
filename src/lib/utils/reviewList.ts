/** @file src/lib/utils/reviewList.ts */

type Named = { name: string };

/** The list finished work waits on, known by its name. */
export const isReviewList = (list: Named) => /review/i.test(list.name);

/**
 * Whether cards on `list` show the done checkbox. With `onlyInReview` (a user setting, #287)
 * just the Review list has it, unless the board has none: its cards could never be completed.
 */
export function canCompleteOn(list: Named, lists: readonly Named[], onlyInReview: boolean) {
	return !onlyInReview || isReviewList(list) || !lists.some(isReviewList);
}
