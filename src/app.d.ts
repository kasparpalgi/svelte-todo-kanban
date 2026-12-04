/** @file src/app.d.ts */
import type { DefaultSession } from '@auth/core/types';
import type {
	D1Database,
	DurableObjectNamespace,
	ExecutionContext
} from '@cloudflare/workers-types';
// See https://svelte.dev/docs/kit/types#app.d.ts

declare global {
	namespace App {
		// interface Error {}
		// interface PageState {}
		/** On Cloudflare Workers; `vite dev` and `vite preview` emulate it with a local D1. */
		interface Platform {
			// D1 (#232): `todzz`, or `todzz-staging` with `--env staging`. All data lives here (#235).
			// HUB (#278): the Durable Object that pushes board and bell changes to open tabs.
			// `vite dev` and `vite preview` cannot run the class: tabs fall back to the 30 s poll.
			env: { DB: D1Database; HUB?: DurableObjectNamespace };
			// As adapter-cloudflare's ambient.d.ts declares it, which nothing here loads.
			ctx: ExecutionContext;
		}
		interface Locals {
			auth: () => Promise<Session | null>;
		}
		interface PageData {
			session?: Session;
			isAdmin?: boolean;
		}
		interface Window {
			SpeechRecognition: typeof SpeechRecognition;
			webkitSpeechRecognition: typeof SpeechRecognition;
		}

		var SpeechRecognition: {
			prototype: SpeechRecognition;
			new (): SpeechRecognition;
		};

		var webkitSpeechRecognition: {
			prototype: SpeechRecognition;
			new (): SpeechRecognition;
		};
	}
}

declare module '@auth/core/types' {
	interface Session {
		user: {
			id: string;
			name?: string | null;
			email?: string | null;
			image?: string | null;
			username?: string | null;
		} & DefaultSession['user'];
	}

	interface JWT {
		userId?: string;
	}
}

declare module 'virtual:pwa-register/svelte' {
	import type { Writable } from 'svelte/store';

	export interface RegisterSWOptions {
		immediate?: boolean;
		onNeedRefresh?: () => void;
		onOfflineReady?: () => void;
		onRegistered?: (registration: ServiceWorkerRegistration | undefined) => void;
		onRegisterError?: (error: Error) => void;
	}

	export function useRegisterSW(options?: RegisterSWOptions): {
		needRefresh: Writable<boolean>;
		offlineReady: Writable<boolean>;
		updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
	};
}

declare module 'virtual:pwa-register/svelte' {
	import type { Writable } from 'svelte/store';

	export interface RegisterSWOptions {
		immediate?: boolean;
		onNeedRefresh?: () => void;
		onOfflineReady?: () => void;
		onRegistered?: (registration: ServiceWorkerRegistration | undefined) => void;
		onRegisterError?: (error: any) => void;
	}

	export function useRegisterSW(options?: RegisterSWOptions): {
		needRefresh: Writable<boolean>;
		offlineReady: Writable<boolean>;
		updateServiceWorker: (reloadPage?: boolean) => Promise<void>;
	};
}

declare module 'virtual:pwa-register' {
	export interface RegisterSWOptions {
		immediate?: boolean;
		onNeedRefresh?: () => void;
		onOfflineReady?: () => void;
		onRegistered?: (registration: ServiceWorkerRegistration | undefined) => void;
		onRegisterError?: (error: any) => void;
	}

	export function registerSW(options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void>;
}

declare module 'virtual:pwa-info' {
	export interface PwaInfo {
		pwaInDevEnvironment: boolean;
		webManifest: {
			href: string;
			linkTag: string;
		};
	}

	export const pwaInfo: PwaInfo | undefined;
}

export {};
