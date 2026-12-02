/** @file src/routes/api/auth/token/+server.ts */
import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import { SignJWT } from 'jose';
import { eq } from 'drizzle-orm';
import { users } from '$lib/server/db/schema';
import type { Ctx } from '$lib/server/ops/op';
import { opCtx } from '$lib/server/ops/run';
import type { RequestHandler } from './$types';

async function userExists(ctx: Ctx, id: string) {
	const [row] = await ctx.d1.select({ id: users.id }).from(users).where(eq(users.id, id));
	return !!row;
}

export const GET: RequestHandler = async (event) => {
	const session = await event.locals.auth();

	if (!session?.user?.id) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	// A `strategy: 'jwt'` session cookie is valid for 90 days and its user id is
	// never re-checked against the DB. If that id belongs to a deleted/merged user
	// (e.g. after account merge #193), a token for it would act as a user that is
	// gone. Reject it so the client clears
	// its cache and the user re-authenticates into the surviving account.
	// Fail OPEN on any lookup error — never lock out a legitimate user over a blip.
	try {
		if (!(await userExists(opCtx(session.user.id, event.platform), session.user.id))) {
			return json({ error: 'User no longer exists' }, { status: 401 });
		}
	} catch (err) {
		console.error('[auth/token] user existence check failed, minting anyway:', err);
	}

	// jose signs with WebCrypto; jsonwebtoken went through Node's crypto polyfill and
	// cost ~2 ms of Worker CPU per mint (#236). The extension reads its user from the
	// old Hasura claims block; #252 drops it with an extension release.
	const token = await new SignJWT({
		'https://hasura.io/jwt/claims': {
			'x-hasura-allowed-roles': ['user'],
			'x-hasura-default-role': 'user',
			'x-hasura-user-id': session.user.id,
			'x-hasura-user-email': session.user.email || '',
			'x-hasura-user-username': session.user.username || ''
		}
	})
		.setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
		.setSubject(session.user.id)
		.setIssuedAt()
		.setExpirationTime('24h')
		.sign(new TextEncoder().encode(env.AUTH_SECRET));

	// No HTTP cache: the browser would cache this at the URL level, with no awareness
	// of which session cookie is active. After a user switch the old response gets
	// served back, giving the new session a JWT stamped with the previous user's ID.
	return json({ token }, { headers: { 'Cache-Control': 'no-store' } });
};
