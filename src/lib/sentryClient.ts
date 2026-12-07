/** @file src/lib/sentryClient.ts */
// The parts of the browser SDK we use, by name, so the lazy chunk leaves out replay,
// feedback and tracing (#279). Only `$lib/sentry` imports this, with import().
export { captureException, captureMessage, init, logger } from '@sentry/sveltekit';
