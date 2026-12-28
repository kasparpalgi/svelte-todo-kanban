> Run with: Opus 5.6 / xhigh
> Machine: dell
> Sessions: multi
> Plan first

# Create new chats and convert them into repos if want

## Original Requirement

[NEVER REMOVE]

make it possible to create new sessions without any context in the beginning and just chat like it would do in Cloud Code but there's always a possibility to click create the repo and then it will create the new board of it and it will connected to created repo on github.

Some are also a list of created chats that were never added to repo.

_From Kanban card `30be2b3f-de0f-4f52-b656-3919dae3da3a`, moved to the agent list._

_GitHub issue #290 — end the commit subject with `(#290)`._


## Plan

**What you get**: a **Chats** page in todzz. "New chat" opens an empty Claude Code session on one of
your computers, with no card, board or repo behind it. You write, Claude answers, and it can use its
tools and make files. A **Create repo** button in the chat makes the GitHub repo and a board connected
to it, and pushes the chat's files there. Chats that never got a repo stay in their own list.

I read "Cloud Code" as Claude Code, and "Some are also a list" as "there is also a list".

### Questions for you

1. **Chat inside todzz, or in the Claude app?** I recommend inside todzz, and the plan below is that.
   The smaller build: todzz only starts the session and links to it on claude.ai/code. Then todzz holds
   just the link, and the chat ends when its window on the computer closes.
2. **Who may use it?** A chat runs commands on your computers without asking, as card runs do, and
   anyone can sign up to todzz. I recommend: you (`ADMIN_EMAILS`) on every machine, Karel only on
   `windows`, Tambet only on `tservo`, nobody else.

No answer means the recommended choice.

### How it works

1. Sending a message saves it in D1 and wakes the runners over the socket they already hold (#282).
2. The chat's machine takes it. On Auto the first free one does, and the chat then stays there, because
   its files are there.
3. The runner starts `claude -p --output-format stream-json` in `~/.kanban-runner/chats/<chat id>`,
   with the chat's id as the session id, and `--resume` for every later message. Tested today: start,
   stream and resume work, also from another folder.
4. Text and tool steps go back to D1 at most every 2 seconds, and the open page shows them at once.

Chats run **beside** the card queue, two at a time per machine, so a 45-minute card does not hold up an
answer. The runner's self-update waits until no chat is answering.

### Decisions

- **Create repo**: name suggested from the title, private by default, owner is your GitHub account or one
  of your organisations. The server makes the repo, the board (Backlog, TODO, Blocked, as in #274) and
  the webhook. If a step fails, pressing the button again continues instead of making a second repo.
- **The files**: the chat's machine connects the folder to the repo and pushes. Then one automatic
  message asks Claude to write what was decided into `CLAUDE.md`, so later cards know it. If that machine
  is off, the board is there at once and the files follow when it is back.
- **After that** the chat goes on in the same folder, and cards run in the normal clone as always. The
  runner pulls before each chat message.
- **Lost session**: Claude Code deletes old session files (30 days by default), so the runner then
  starts a new session with the saved chat as its first message.
- **Safe text**: answers are Markdown with raw HTML escaped, since they can quote web pages.
- **Errors show in the chat**: usage limit (with the reset time), logged out, machine not answering.
- **D1**: tables `chats` (user, title, machine, model, effort, status, repo, board) and `chat_messages`
  (role, text, tool steps, status, error). "Never added to a repo" means `repo` is empty.

### Sessions

Each one ships and works by itself. The session that builds one writes the next as a Backlog card.

**Session 1: chat and the list**
- todzz, new: `db/schema/chats.ts` and its migration, `ops/chats.ts`, `ops/d1/chats.ts`,
  `server/chatAccess.ts`, `server/runner/chats.ts`, `server/runner/d1/chats.ts`, `stores/chats.svelte.ts`,
  `components/chat/*`, `routes/[lang]/chats/` (the list, and one chat)
- todzz, changed: the op and runner-op registries and results, `live/publish.ts`, `UserMenu.svelte`,
  `shortcutAlias.ts` (reserve `chats`), en/et/cs texts
- klarity-claude-kit, new: `runner/src/chat.js`, `runner/src/chatStream.js` and tests; changed:
  `live.js`, `run.js`, `config.example.json`, the runner README
- Includes the Stop button, model, effort and machine choice, and voice input (the card's component)

**Session 2: Create repo**
- todzz: `routes/api/github/create-repo`, the webhook code moved from its route to `server/github/webhook.ts`
  so both use it, `CreateRepoDialog.svelte`, links between chat and board
- runner: `chatRepo.js` (connect the folder, commit without `.env` or `node_modules`, push)

**Session 3: the rest**: rename and delete a chat, images in a message, cost per chat in Claude usage.

### Acceptance criteria

Session 1
- [ ] A new chat with no board or repo gets an answer, and a second message remembers the first
- [ ] The answer appears step by step without a reload, and is still there after one
- [ ] A chat answers while a card is running on the same machine
- [ ] Stop ends the answer within 10 seconds, and the next message still works
- [ ] A user who is not allowed gets 403 from every chat op and sees no menu item
- [ ] Nobody can read or write another user's chat; a pinned user's chat runs only on their machine
- [ ] With the session file deleted, the chat still knows what was said
- [ ] Phone width and dark mode looked at; texts in en, et and cs
- [ ] `npm run check` and unit tests pass here, `npm test` in the runner

Session 2
- [ ] Create repo gives a private GitHub repo, a board connected to it, a webhook and the chat's files in it
- [ ] The chat leaves the "not in a repo" list and links to its board
- [ ] A card moved to TODO on the new board runs
- [ ] A name already taken shows a clear error; a retry after a failure makes no second repo or board

Session 3
- [ ] Rename and delete work, and delete removes the folder on the machine too
- [ ] An image in a message reaches Claude; the chat's cost shows in Claude usage

## Results

**Summary**: this was the planning run, so no code was written. **Approve the plan: comment on the card,
then move it back to the agent list.** Answer the two questions in that comment, or leave them out to
take the recommended choices.

**Files changed**: only this file.

**Verification**: read the board, GitHub, live-update and runner code in both repos. Tested the Claude CLI
(2.1.358) on dell with a small model: a session started with my own id, streamed its answer, and resumed
from the same and from another folder.

**Acceptance criteria**: none can be ticked yet; they are for the building sessions.

**Deviations**: None.

**Found on the way, not part of this task**: cards may have the hole question 2 is about. Sign-up is open,
the runners' `boards` op returns every user's connected boards, and I found no check on whose cards they
run. So a stranger's board with a public repo might get its cards run on your computers, without permission
prompts. I read this in the code and did not try it. It deserves its own card, before this one.
