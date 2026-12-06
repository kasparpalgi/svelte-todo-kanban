> Run with: Opus 5.5 / medium
> Machine: dell

# Transcription failed

## Original Requirement

[NEVER REMOVE]

Voice input

_From Kanban card `822cafa7-ccf6-4dd1-843c-3919cd5efb69`, moved to the agent list._

_GitHub issue #278 — end the commit subject with `(#278)`._

## Results

**Summary** — The production `logs` table showed the cause. On 2026-12-06 19:19 UTC, Android Chrome 158 on
`/en/kaspar/server` logged `failed to call OrtRun() … mapAsync on GPUBuffer: [Device] is lost`.
The WebGPU session loaded, then the phone lost its GPU device during inference. #276 only fell
back to the CPU when *loading* failed, so a GPU failure during a run reached the user as
"Transcription failed". Now the worker retries the same recording on WASM when any WebGPU load or
run fails, and stops using the GPU for the rest of the worker's life. The page also stores
`whisper-no-gpu` in localStorage, so later visits on that device go straight to the CPU.
(The other "Transcription failed" in the log, `500` on 2026-12-04 11:22 UTC, came from the old Groq
path before #276 deployed.)

**Files changed** — modified `src/lib/voice/whisper.worker.ts`, `src/lib/voice/localWhisper.ts`,
`package.json` (patch bump).

**Verification**
- `npm run check`: 0 errors, 0 warnings.
- `vitest`: 75 files, 619 tests pass.
- Not reproduced live: a GPU device loss cannot be triggered in headless Chromium. The WASM path
  that the retry uses is the one tested end to end in #276.

**Deviations** — None. The card had only the title and "Voice input", so the production log
decided which failure to fix.

## Results — second pass ("Same error")

**Summary** — At 2026-12-06 19:27 UTC, after the first fix deployed, the phone logged the same
`[Device] is lost` error. The deployed worker had the in-worker CPU retry, so either the WASM
retry failed inside the same worker (a lost WebGPU device can leave that worker's ONNX runtime
unusable) or the phone still ran the cached old code. Changes now:
- Phones (`Android|iPhone|iPad|Mobile` in the user agent) never use WebGPU for Whisper.
- If a GPU run fails anywhere else, the page sets `whisper-no-gpu`, **terminates the worker**,
  and retries the recording once on the CPU in a fresh worker. The worker lost its own fallback
  and only reports which device failed.

**Files changed** — `src/lib/voice/whisper.worker.ts`, `src/lib/voice/localWhisper.ts`, `package.json`.

**Verification** — `npm run check` 0/0; voice unit tests pass. The phone itself is not tested
here. The next voice note on the phone should go straight to the CPU (a q8 decoder download on
first use).
