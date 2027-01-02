// The error page's button went to /[object Object]: the locale store, not its value (#291).
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import NothingHere from '../NothingHere.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

it('goes to the home page', async () => {
	const screen = render(NothingHere, { text: 'Oops' });
	await screen.getByRole('button').click();
	expect(goto).toHaveBeenCalledWith('/');
});
