# AI on cards with Claude on Karel, and no stuck-card polling

## Original Requirement

[NEVER REMOVE]

> 1. Use Karel Claude Code subscription and Opus 5.6 medium instead so the project is in context.
> 2. Yes 60 but first think if that has to be there at all or move to another Cloudfare account,
>    Vercel, Karel somewhere else. Remember: Things shall be modular anyway so multiusable preferrably
>    by multiple projects, hosted separate etc.

Answers to the two questions of #291: (1) the app's OpenAI key is rejected, so AI planning fails;
(2) may the runners look for stuck cards every 60 minutes instead of 15?

## Results

**AI with the project in context.** Planning, the AI button and voice correction now run on Karel's
Claude Code subscription, Opus 5.6 / medium, for the `ADMIN_EMAILS` account only. Everyone else keeps
OpenAI, whose app key is still rejected.

- New shared service `claude-gateway` (server repo, `Karel/claude-gateway`), separate from the wall
  screen's `ask-claude`. Each project gets its own token and list of repos.
- Claude can only read, and only a copy of the repo's committed files, so never an `.env`. An attempt
  to read a file outside the copy was refused.
- Measured: voice correction 2 s, a plan with this repo 18 s. It named the right files and noticed that
  the hover buttons do not work on a phone.
- A plan takes longer now, so it is dropped if the card was edited, moved or deleted meanwhile.
- App code: `src/lib/server/{ai,claude}.ts`, `src/lib/api/planPass.ts`.

**Stuck cards.** The runners' check is gone (klarity-claude-kit#66). It never healed a card in any log
we have, and asked for each repo on each machine every 15 minutes. The Kanban now checks itself hourly
with one query (132 rows) and writes the missing file: `src/lib/server/taskSync/stuck.ts`.

**Found on the way: the HTTP 404s.** A page render stopped by the CPU limit left SvelteKit's global
`base` path changed, and that Worker instance then answered 404 to everything, saves too. Fixed with
`paths.relative: false` in `svelte.config.js`.

**Checks.** `npm run check` 0 errors; server tests 558/559 with other suites running, the one timeout
passes alone (13/13); client 97/97; runner 353/353; 17 browser tests on the final build; live create
and move check on production. Not tested: the AI buttons signed in as the admin on production (tested
on a local build against the real gateway).

The cron is registered, its handler ran locally and the op it calls answers on production; its first own
run on production (00:17 on 30 December) had not happened when this was written.

**Left.** "Kui pood muudab töö kirjeldust…" (life-effect-front) has sat in the agent list without a task
file since 17 September. It is too old for the hourly check: move it out and back to queue it.
