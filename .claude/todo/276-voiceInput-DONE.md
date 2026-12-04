> Run with: Opus 5.5 / medium

# Voice input

## Original Requirement

[NEVER REMOVE]

At the moment, voice input doesn't work on the tools on board. It gave me error and make it work and preferably use some downloaded free model that I use on my Omarchi laptop. That's really good one and it is just the free downloaded one and works pretty well.

Also, remove all the wake word related stuff and move it into the easy AZY app where on 4-Rach-screen there is voice input that will be the only place where voice input will live check what is built there and see what is better in this repo and the implement there you want it perfect over there and fully removed from here

Push notifications are not configured error also fix

_From Kanban card `55691873-2c57-4594-9e2f-a24e2caba205`, moved to the agent list._

_GitHub issue #276 — end the commit subject with `(#276)`._

## Results

**Summary**

- **Why voice input failed:** the user's provider was "OpenAI Whisper", and the app's `OPENAI_API_KEY`
  on the Worker is revoked (OpenAI answers "Incorrect API key"), so `/api/transcribe` returned 500
  (prod log 2026-12-04 11:22).
- **Fix: Whisper on the device, free.** This is the same open Whisper model that local dictation
  tools (e.g. the one on Omarchy) run. It now runs in the browser: transformers.js 4.3.2 loads from
  jsDelivr inside a Web Worker, the ONNX model comes from the Hugging Face hub, and the browser caches
  both after the first use. Nothing is added to the bundle, no API key is needed and no audio leaves
  the device. It uses WebGPU when the browser has it and WASM otherwise. English uses
  `whisper-base` (~80 MB); Estonian and Czech use `whisper-small` (~250 MB), because base is weak
  outside English. The language follows the app's locale, so Whisper transcribes instead of
  translating. While the model downloads, the mic shows a percentage. The output length is capped
  by the clip's duration and the encoder stays fp32, which stops Whisper's repetition loop (seen on
  the first try).
- It is the new default provider. A stored `whisper` (OpenAI) setting now reads as this one, and the
  OpenAI option is gone. Groq (own key) and the browser's built-in recogniser are still offered.
  `/api/transcribe` is Groq-only and now requires a session.
- Fixed `startAutomatically` (mobile-add page), which never started for recorded providers: that
  branch returned before the auto-start.
- **Wake word removed from ToDzz:** header mic, `voiceAssistant` store, `voiceCommands`, the
  settings toggle and the wake-word field, locale keys, and both tests.
- **EZY:** `kasparpalgi/ezysmart-web` already has a better voice setup on `/screen`. It has an
  on-device "Hei Iizi" keyword spotter (sherpa-onnx in a Worker, tested against radio for false
  wakes), real commands (radio, music, stop) in Estonian and English, and Android's own recogniser
  in the app (todos 044, 058, 129, 132). The ToDzz assistant only answered "what can you do?", so
  there was nothing better to port. The one idea worth taking there is this on-device Whisper for
  the command sentence, because Chrome has no on-device Estonian. That repo is not cloned on this
  Mac and needs its own task there, so it was not started from here.
- **"Push notifications are not configured":** the store reads `PUBLIC_VAPID_PUBLIC_KEY` from
  `$env/dynamic/public`, which on Cloudflare is the Worker's runtime env. The key was only in the
  deploy workflow's build env, and `cf-secrets.sh` skips `PUBLIC_*`, so the Worker never had it. It
  is now a `vars` entry in `wrangler.jsonc`, for production and staging. It is a public key; the
  private half is still the `VAPID_PRIVATE_KEY` secret.

**Files changed**

- Created: `src/lib/voice/whisper.worker.ts`, `src/lib/voice/localWhisper.ts`,
  `src/lib/voice/__tests__/localWhisper.test.ts`
- Modified: `src/lib/components/todo/VoiceInput.svelte`,
  `src/lib/components/settings/SpeechToTextIntegration.svelte`,
  `src/routes/api/transcribe/+server.ts`, `src/routes/[lang]/+layout.svelte`,
  `src/lib/locales/{en,et,cs}/common.json`, `wrangler.jsonc`,
  `package.json` (0.55.0)
- Deleted: `src/lib/components/voice/VoiceAssistant.svelte`, `src/lib/stores/voiceAssistant.svelte.ts`,
  `src/lib/utils/voiceCommands.ts` and their two tests

**Verification**

- `npm run check`: 0 errors, 0 warnings. Unit tests (`vitest`): 74 files, 684 tests pass.
- `npm test` e2e: the auth setup failed before `npm run db:local` (the worktree's local D1 rejected
  the test login). That is environmental; nothing here touches auth.
- Svelte autofixer: no issues. Its suggestions were about the existing form-init `$effect` and the
  deprecated `$app/stores` (moved to `$app/state`).
- **Live, end to end:** `vite preview` on a fresh local D1, signed in as the test user. Headless
  Chromium's fake microphone played a `say` recording on `/en/test/tests-board/mobile-add`: the
  model downloaded and the text appeared ("Buy Milk and Brett tomorrow morning, then call the
  plumber about the kitchen sink."), 24 s including the download, on the WASM path.
- Staging version upload: wrangler lists `env.PUBLIC_VAPID_PUBLIC_KEY`, and the key reaches the
  browser. The voice test could not run on the `*.workers.dev` preview: Hugging Face refuses CORS
  to that origin in the browser. `www.todzz.eu` and `localhost` fetch the model fine, both checked
  in Chromium.
- Not tested: Estonian (`whisper-small`, there is no Estonian `say` voice), the WebGPU path, and
  actually delivering a push. The subscribe step no longer stops at "not configured"; whether
  `web-push` sends from the Worker shows on the first real notification.

**Deviations**

- The OpenAI provider for voice was removed instead of fixed. The revoked `OPENAI_API_KEY` still
  breaks the other AI features on the paid plan (AI correction, `/api/ai`). Renew that secret with
  `npx wrangler secret put OPENAI_API_KEY`.
- EZY: compared and reported above, nothing ported, because EZY's voice is already ahead.
- The deploy workflow still sets `PUBLIC_VAPID_PUBLIC_KEY` in its build env. It is unused now, but
  the push token has no `workflow` scope, so that line stays; it does no harm.
