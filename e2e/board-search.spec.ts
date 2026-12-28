/** @file e2e/board-search.spec.ts */
// #288: the search scrolls to a few results, they open without closing the filters first, and
// Enter opens the only one. Matching by issue number is unit tested (todoFiltering).
import { test, expect, type Locator, type Page } from '@playwright/test';
import { addCards, closeModals, createList, deleteList, gotoBoard } from './board';

test.describe.serial('Board search', () => {
	const lists: Locator[] = [];
	let page: Page;
	let stamp: string;

	const board = () => page.locator('[data-board-container]');
	const search = () => page.locator('#filter-search');
	const card = (name: string) => page.locator('[data-todo-id]', { hasText: `${name} ${stamp}` });

	/** Search from the board's left edge, so a match in the last list is off-screen. */
	async function searchFor(term: string) {
		await board()
			.locator('.overflow-x-auto')
			.first()
			.evaluate((el) => (el.scrollLeft = 0));
		await page.keyboard.press('Control+f');
		await search().fill(term);
	}

	async function expectOpenWithoutFilters(name: string) {
		await expect(page).toHaveURL(new RegExp(`card=${name.toLowerCase()}-`));
		await expect(search()).toBeHidden();
		await expect(page.getByTestId('clear-filters-banner')).toBeHidden();
		await closeModals(page);
		await expect(page).not.toHaveURL(/card=/);
	}

	test.beforeAll(async ({ browser }, testInfo) => {
		test.setTimeout(90_000);
		stamp = `${Date.now()}-${testInfo.repeatEachIndex}`;
		page = await browser.newPage();
		await gotoBoard(page);
		for (const n of [1, 2, 3, 4]) lists.push(await createList(page, `Search${n} ${stamp}`));
		await addCards(lists[3], [`Apple ${stamp}`, `Pear ${stamp}`]);
		// Saved first: a card has no address before its real id arrives.
		for (const name of ['Apple', 'Pear'])
			await expect(card(name).locator('a[aria-keyshortcuts]')).toHaveAttribute(
				'href',
				new RegExp(`card=${name.toLowerCase()}-`)
			);
	});

	test.afterAll(async () => {
		for (const list of lists) await deleteList(page, list);
		await page.close();
	});

	test('scrolls to the only result, and Enter opens it', async () => {
		await searchFor(`apple ${stamp}`);
		await expect(page.getByText('Press Enter to open it')).toBeVisible();
		await expect(card('Pear')).toBeHidden();
		await expect(card('Apple')).toBeInViewport({ ratio: 1 });
		await search().press('Enter');
		await expectOpenWithoutFilters('Apple');
	});

	test('Enter right after typing opens it too', async () => {
		await searchFor(`pear ${stamp}`);
		await search().press('Enter');
		await expectOpenWithoutFilters('Pear');
	});

	test('scrolls to a few results, which open with a click', async () => {
		await searchFor(stamp);
		await expect(card('Pear')).toBeInViewport({ ratio: 1 });
		await expect(page.getByText('Press Enter to open it')).toBeHidden();
		await card('Pear').click();
		await expectOpenWithoutFilters('Pear');
	});
});
