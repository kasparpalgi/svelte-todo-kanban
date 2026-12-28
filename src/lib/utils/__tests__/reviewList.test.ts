import { describe, expect, it } from 'vitest';
import { canCompleteOn } from '../reviewList';

const todo = { name: 'To do' };
const review = { name: 'In review' };

describe('canCompleteOn', () => {
	it('allows every list by default', () => {
		expect(canCompleteOn(todo, [todo, review], false)).toBe(true);
	});

	it('allows only the Review list when the setting is on', () => {
		expect(canCompleteOn(todo, [todo, review], true)).toBe(false);
		expect(canCompleteOn(review, [todo, review], true)).toBe(true);
	});

	it('allows every list on a board without a Review list', () => {
		expect(canCompleteOn(todo, [todo], true)).toBe(true);
	});
});
