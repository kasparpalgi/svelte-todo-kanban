// A language we do not have broke every date on the page (#291).
import { expect, it, vi } from 'vitest';
import { load } from './+layout.server';

vi.mock('$lib/server/admin', () => ({ isAdminEmail: () => false }));

const open = (path: string, lang: string) => {
	const session = { user: { id: 'u', email: 'u@x.test' } };
	const event = {
		url: new URL(path, 'https://www.todzz.eu'),
		params: { lang },
		locals: { auth: async () => session }
	};
	return load(event as unknown as Parameters<typeof load>[0]);
};

it('sends an unknown language to the default one, same page', async () => {
	await expect(open('/[object Object]/me/work?card=a', '[object Object]')).rejects.toMatchObject({
		status: 302,
		location: '/en/me/work?card=a'
	});
});

it('opens a known language as it is', async () => {
	expect(await open('/et/me/work', 'et')).toMatchObject({ isAdmin: false });
});
