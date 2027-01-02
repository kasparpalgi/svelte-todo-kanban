/** @file src/hooks.server.ts */
import { env } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';
import { PUBLIC_APP_ENV } from '$env/static/public';
import { SvelteKitAuth, type SvelteKitAuthConfig } from '@auth/sveltekit';
import type { Adapter } from '@auth/core/adapters';
import { sequence } from '@sveltejs/kit/hooks';
import Google from '@auth/sveltekit/providers/google';
import Nodemailer from '@auth/sveltekit/providers/nodemailer';
import Credentials from '@auth/sveltekit/providers/credentials';
import type { Provider } from '@auth/sveltekit/providers';
import type { Handle, HandleServerError } from '@sveltejs/kit';
import type { d1Auth } from '$lib/server/auth/d1';
import { readOnlyHandle } from '$lib/server/readOnly';
import { serverLog } from '$lib/server/log';

// Extend the Session and JWT types to include custom properties
declare module '@auth/core/types' {
	interface Session {
		accessToken?: string;
		error?: string;
	}

	interface JWT {
		userId?: string;
		accessToken?: string;
		refreshToken?: string;
		expires_at?: number;
		error?: string;
	}
}

const maxAge = PUBLIC_APP_ENV ? 90 * 24 * 60 * 60 : 3 * 24 * 60 * 60; // 90 days vs 3 days

const providers: Provider[] = [
	Google({
		clientId: env.AUTH_GOOGLE_ID,
		clientSecret: env.AUTH_GOOGLE_SECRET,
		// Google verifies email ownership, so linking by email is safe here: a Google
		// sign-in whose email already belongs to a user links to that user instead of
		// creating a second account or crashing on the `users_email_key` unique
		// constraint. Prevents duplicate users for the same email address (#195).
		allowDangerousEmailAccountLinking: true,
		authorization: {
			params: {
				scope:
					'openid https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
				access_type: 'offline',
				prompt: 'consent'
			}
		}
	}),
	Nodemailer({
		server: {
			host: env.EMAIL_SERVER_HOST,
			port: Number(env.EMAIL_SERVER_PORT),
			auth: {
				user: env.EMAIL_SERVER_USER,
				pass: env.EMAIL_SERVER_PASSWORD
			}
		},
		from: env.EMAIL_FROM
	})
];

type Passwords = Omit<ReturnType<typeof d1Auth>, 'adapter'>;

/** Email/Password sign-in and sign-up, checked against D1. */
const passwordProvider = ({ createPasswordUser, verifyUserPassword }: Passwords) =>
	Credentials({
		id: 'credentials',
		name: 'Email and Password',
		credentials: {
			email: { label: 'Email', type: 'email' },
			password: { label: 'Password', type: 'password' },
			mode: { label: 'Mode', type: 'text' }, // 'login' or 'signup'
			name: { label: 'Name', type: 'text' } // Only for signup
		},
		async authorize(credentials) {
			try {
				const { email, password, mode, name } = credentials as {
					email: string;
					password: string;
					mode?: string;
					name?: string;
				};

				if (!email || !password) {
					throw new Error('Email and password are required');
				}

				if (mode === 'signup') {
					if (!name) {
						throw new Error('Name is required for signup');
					}
					// Fails on the users_email_key constraint when the email is taken
					return await createPasswordUser(email, name, password);
				}

				// null means no such user or a wrong password
				return await verifyUserPassword(email, password);
			} catch (error) {
				console.error('Auth error:', error);
				return null;
			}
		}
	});

if (PUBLIC_APP_ENV !== 'production') {
	providers.push(
		Credentials({
			id: '166ca52b-4ecf-4d30-842f-95f97656aeb5',
			name: 'Test Login',
			credentials: {
				email: { label: 'Email', type: 'email' }
			},
			async authorize(credentials) {
				if (credentials.email === 'test@test.com') {
					return {
						id: '166ca52b-4ecf-4d30-842f-95f97656aeb5',
						name: 'Test User',
						email: 'test@test.com'
					};
				}
				return null;
			}
		})
	);
}

/** The D1 adapter and password checks (#259). Loaded per request, not imported at the
 * top: the Drizzle schema, relations and signUp stay out of every cold start (#236, #247),
 * and SvelteKit's build-time analyse step has no DB binding. */
async function backend(platform: App.Platform | undefined) {
	const binding = platform?.env?.DB;
	if (!binding) throw new Error('The D1 binding DB is missing');
	return (await import('$lib/server/auth/d1')).d1Auth(binding);
}

const { handle: authHandle, signOut } = SvelteKitAuth(async (event) => {
	const { adapter, ...passwords } = await backend(event.platform);
	return config(adapter, [...providers, passwordProvider(passwords)]);
});

const config = (adapter: Adapter, providers: Provider[]): SvelteKitAuthConfig => ({
	adapter,
	providers,
	secret: env.AUTH_SECRET,
	trustHost: true,
	session: {
		strategy: 'jwt',
		maxAge: maxAge
	},
	callbacks: {
		jwt: async ({ token, user, account }) => {
			// Initial sign in
			if (account && user) {
				console.log('Initial sign in - Account:', {
					provider: account.provider,
					hasAccessToken: !!account.access_token,
					hasRefreshToken: !!account.refresh_token,
					expiresAt: account.expires_at
				});

				token.userId = user.id;
				token.accessToken = account.access_token;
				token.refreshToken = account.refresh_token;
				token.expires_at = account.expires_at;
				return token;
			}

			// Password and magic-link sessions have no Google token to refresh; without
			// this they called Google (and failed) on every request.
			if (!token.refreshToken) return token;

			// Token is still valid
			if (Date.now() < (token.expires_at as number) * 1000) {
				return token;
			}

			// Token has expired, try to refresh it
			console.log('Refreshing token');
			try {
				const response = await fetch('https://oauth2.googleapis.com/token', {
					headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
					body: new URLSearchParams({
						client_id: env.AUTH_GOOGLE_ID,
						client_secret: env.AUTH_GOOGLE_SECRET,
						grant_type: 'refresh_token',
						refresh_token: token.refreshToken as string
					}),
					method: 'POST'
				});

				const newTokens = await response.json();

				if (!response.ok) {
					console.error('Error refreshing token:', newTokens);
					throw newTokens;
				}

				console.log('Token refreshed successfully');
				return {
					...token,
					accessToken: newTokens.access_token,
					expires_at: Math.floor(Date.now() / 1000 + newTokens.expires_in),
					refreshToken: newTokens.refresh_token ?? token.refreshToken,
					error: undefined
				};
			} catch (error) {
				console.error('Error refreshing access token', error);
				// Retry in 5 min, not on every request: with the old expires_at kept, a dead
				// refresh token cost a Google round trip on each page and token mint (#213).
				return {
					...token,
					expires_at: Math.floor(Date.now() / 1000) + 5 * 60,
					error: 'RefreshAccessTokenError'
				};
			}
		},
		session: async ({ session, token }) => {
			if (token && token.userId) {
				session.user.id = token.userId as string;
				session.accessToken = token.accessToken as string;
				session.error = token.error as string | undefined;
			}
			return session;
		}
	}
});

// Auth.js re-runs the whole session check (decrypt, callbacks, re-encrypt, maybe a
// Google refresh) on every locals.auth() call. This handle, the layout load and
// /api/auth/token each call it, so share one result per request (#213).
const memoAuthHandle: Handle = ({ event, resolve }) => {
	const auth = event.locals.auth;
	let session: ReturnType<typeof auth> | undefined;
	event.locals.auth = () => (session ??= auth());
	return resolve(event);
};

const securityHandle: Handle = async ({ event, resolve }) => {
	const url = event.url;
	const session = await event.locals.auth();
	const isBoardRoute = url.pathname.match(/^\/[^/]+\/[^/]+\/[^/]+/);

	if (
		!session &&
		isBoardRoute &&
		!url.pathname.includes('/signin') &&
		!url.pathname.includes('/api')
	) {
		return new Response(null, {
			status: 302,
			headers: { Location: '/signin' }
		});
	}

	const response = await resolve(event);

	if (
		!url.pathname.includes('/api') &&
		!url.pathname.match(/\.(css|js|svg|png|jpg|jpeg|gif|woff|woff2)$/)
	) {
		response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
		response.headers.set('Pragma', 'no-cache');
		response.headers.set('Expires', '0');
	}

	return response;
};

// Sentry (#279), loaded on the first request that has a DSN, so neither the SDK nor its
// set-up is in a cold start without one.
let sentry: Promise<Handle> | undefined;
const sentryHandle: Handle = async (input) => {
	const dsn = publicEnv.PUBLIC_SENTRY_DSN;
	if (!dsn) return input.resolve(input.event);
	sentry ??= import('$lib/server/sentry').then((m) => m.sentryHandle(dsn));
	return (await sentry)(input);
};

/** Real bugs only: SvelteKit does not call this for error() throws, and its own 4xx are bad
 * requests (404 unknown route, 405 a bot's POST to /xmlrpc.php, #291). */
export const handleError: HandleServerError = ({ error, status, event }) => {
	if (status >= 500) serverLog.error('hooks.server', `${event.route.id ?? 'no route'}`, error);
	return { message: 'An unexpected error occurred' };
};

export { signOut };
export const handle = sequence(
	sentryHandle,
	readOnlyHandle,
	authHandle,
	memoAuthHandle,
	securityHandle
);
