/** @file e2e/board-ease-of-use.spec.ts */
// #287: drop a card in the empty space beside a long list, and open a completed card.
import { test, expect, type Locator, type Page } from '@playwright/test';
import { addCards, createList, deleteList, gotoBoard } from './board';

test.describe.serial('Board ease of use', () => {
	let page: Page;
	let long: Locator;
	let short: Locator;
	let cards: string[];

	test.beforeAll(async ({ browser }, testInfo) => {
		test.setTimeout(90_000);
		const stamp = `${Date.now()}-${testInfo.repeatEachIndex}`;
		cards = Array.from({ length: 8 }, (_, i) => `Card${i} ${stamp}`);
		page = await browser.newPage();
		await gotoBoard(page);
		long = await createList(page, `Long ${stamp}`);
		short = await createList(page, `Short ${stamp}`);
		await addCards(long, cards);
	});

	test.afterAll(async () => {
		await deleteList(page, long);
		await deleteList(page, short);
		await page.close();
	});

	test('drops a card straight into the space below a short list', async () => {
		const last = cards[cards.length - 1];
		const card = long.locator('[data-todo-id]', { hasText: last });
		// Saved first: a card is redrawn when its real id arrives, which ends a drag under way.
		await expect(card.locator('a[aria-keyshortcuts]')).toHaveAttribute('href', /card=card7-/);
		await card.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
		const src = await card.boundingBox();
		const column = await short.boundingBox();
		if (!src || !column) throw new Error('bounding boxes unavailable');
		const y = src.y + src.height / 2;
		expect(y).toBeGreaterThan(column.y + column.height); // really below the list

		await page.mouse.move(src.x + src.width / 2, y);
		await page.mouse.down();
		await page.mouse.move(src.x + src.width / 2 + 12, y, { steps: 4 });
		await page.mouse.move(column.x + column.width / 2, y, { steps: 14 });
		await expect(page.getByTestId('column-drop-zone').first()).toBeVisible();
		if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
		await page.mouse.up();

		await expect(short.locator('[data-todo-id]', { hasText: last })).toBeVisible();
		await expect(page.getByTestId('column-drop-zone')).toHaveCount(0);
	});

	test('opens a completed card without restoring it', async () => {
		await long
			.locator('[data-todo-id]', { hasText: cards[0] })
			.getByRole('button', { name: /mark.*complete/i })
			.click();
		await page.getByRole('link', { name: cards[0], exact: true }).click();

		await expect(page.locator('[data-card-modal]')).toBeVisible();
		await expect(page).toHaveURL(/\?card=/);
	});
});
