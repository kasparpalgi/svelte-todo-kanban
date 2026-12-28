/** @file src/lib/server/taskfile.ts */
/** Turn a Kanban card into the body of `doc/todo/NNN-name-TODO.md`. */
import { isHtmlContent } from '$lib/utils/markdown';

/** "Fix the login redirect" -> "fixTheLoginRedirect" */
export function camelName(title: string): string {
	const words = (title || '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.split(' ')
		.filter(Boolean)
		.slice(0, 4);
	if (!words.length) return 'kanbanTask';
	return (
		words[0] +
		words
			.slice(1)
			.map((w) => w[0].toUpperCase() + w.slice(1))
			.join('')
	);
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	'#39': "'",
	nbsp: ' '
};

/**
 * The card editor stores bodies as markdown, so task files get them verbatim. Cards written
 * before that switch still hold editor HTML — those get flattened to markdown-ish text here.
 */
export function toText(content?: string | null): string {
	if (!isHtmlContent(content)) return (content ?? '').trim();
	return content
		.replace(/<li\b[^>]*>/gi, '\n- ')
		.replace(/<(br|\/p|\/h[1-6]|\/ul|\/ol|\/div)\b[^>]*>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&([a-z]+|#\d+);/gi, (m, e) => ENTITIES[e.toLowerCase()] ?? m)
		.replace(/[ \t]+$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/**
 * A tier label is `<Name> <version> / <effort>` — the runner pins that exact model
 * id, so the version is not decoration. `latest` is what a bare family name means,
 * and it must match `latest` in the runner's own `classify.js`: when the two drift,
 * a card asking for a bare family gets a version nobody picked (issue #38).
 */
const FAMILIES: Record<
	string,
	{ name: string; latest: string; effort: string; efforts?: string[] }
> = {
	fable: { name: 'Fable', latest: '5.1', effort: 'high' },
	opus: { name: 'Opus', latest: '5.6', effort: 'high' },
	sonnet: { name: 'Sonnet', latest: '5.6', effort: 'medium' },
	haiku: { name: 'Haiku', latest: '4.5', effort: 'low' },
	// Free Gemini 3.8 Flash, run by aider on the runner; it thinks at low/medium/high only.
	gemini: { name: 'Gemini', latest: '3.8', effort: 'medium', efforts: ['low', 'medium', 'high'] }
};

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

function label(family: string, version?: string | null, effort?: string | null): string | null {
	const f = FAMILIES[family];
	if (!f) return null;
	const allowed = f.efforts ?? EFFORTS;
	let e = effort && EFFORTS.includes(effort.toLowerCase()) ? effort.toLowerCase() : f.effort;
	if (!allowed.includes(e)) e = allowed[allowed.length - 1];
	return `${f.name} ${version || f.latest} / ${e}`;
}

const NAMED = /\b(fable|opus|sonnet|haiku|gemini)\b[ \t]*(\d+(?:\.\d+)?)?[ \t]*(?:\/[ \t]*(\w+))?/i;
const PREFIXED = new RegExp(`run with:[ \\t]*${NAMED.source}`, 'i');

/** Looks for a hand-typed tier in card prose ("Run with: opus 4.8 / xhigh" or a bare "Sonnet 4.6"). Null when nothing is named. */
function detectRunWith(text: string): string | null {
	for (const re of [PREFIXED, NAMED]) {
		const m = re.exec(text || '');
		if (m) return label(m[1].toLowerCase(), m[2], m[3]);
	}
	return null;
}

/** The card may name its own tier ("Run with: opus" or "Sonnet 4.6"); otherwise assume a normal feature. */
export function runWithLabel(text: string): string {
	return detectRunWith(text) ?? (label('sonnet') as string);
}

/**
 * `agent_model` is a family, optionally version-pinned: `sonnet`, `sonnet-4.6`,
 * `opus-4.8`. An unpinned family means that family's latest.
 */
function fieldLabel(model: string, effort?: string | null): string | null {
	const [family, version] = model.toLowerCase().split(/[-@]/, 2);
	return label(family, version, effort);
}

/**
 * Which computer runs the task. The runner slugs the `> Machine:` line the same way
 * before matching it against the names it answers to, so `Karel Ubuntu`,
 * `karel-ubuntu` and `KAREL UBUNTU` are one machine. Slug on the way out too — the
 * stored string's spelling is not worth trusting.
 */
const machineSlug = (s?: string | null): string =>
	String(s ?? '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export interface TaskCard {
	id: string;
	title: string;
	content?: string | null;
	agent_model?: string | null;
	agent_effort?: string | null;
	agent_machine?: string | null;
	agent_plan_first?: boolean | null;
	agent_sessions?: string | null;
	github_issue_number?: number | null;
}

/**
 * `> Machine: karel` — the line the runner reads to decide the task is its own.
 * Null when the card is on *auto*: a file with no such line is *unaddressed*, and the
 * first free runner claims it by pushing its own line (klarity-claude-kit claim.js).
 * So auto must emit nothing at all rather than a line naming a machine.
 */
const machineLine = (card: TaskCard): string | null => {
	const slug = machineSlug(card.agent_machine);
	return slug ? `> Machine: ${slug}` : null;
};

/**
 * `> Plan first` — the card's checkbox. The agent's first run then writes `## Plan` and
 * ends BLOCKED for a person to approve; re-queued, it builds that plan
 * (svelte-hasura-boilerplate#70).
 */
const PLAN_FIRST = '> Plan first';
const planFirstLine = (card: TaskCard) => (card.agent_plan_first ? PLAN_FIRST : null);

/**
 * `> Sessions: multi` — the card's dropdown (#289). dev-kit's /todo then builds a first part
 * that ships by itself, files follow-ups for the rest and says what to run next; on
 * `possibly multi` the agent decides that itself. One session is the default: no line.
 */
const SESSIONS: Record<string, string> = { multi: 'multi', possible: 'possibly multi' };
const sessionsLine = (card: TaskCard) => {
	const sessions = SESSIONS[card.agent_sessions ?? ''];
	return sessions ? `> Sessions: ${sessions}` : null;
};

/** The `> Run with:` / `> Machine:` / `> Sessions:` / `> Plan first` lines that open the file. */
function header(card: TaskCard, runWith: string | null): string[] {
	const lines = [
		runWith && `> Run with: ${runWith}`,
		machineLine(card),
		sessionsLine(card),
		planFirstLine(card)
	].filter((l): l is string => Boolean(l));
	return lines.length ? [...lines, ''] : [];
}

/**
 * The `agent_model`/`agent_effort` card fields win when set. Otherwise fall back to a
 * hand-typed "Run with:" line in the card's own text (older cards, before the fields
 * existed). Null means the card is on *auto* — omit the line so the runner's classifier
 * picks the tier itself.
 */
function resolveRunWith(card: TaskCard, body: string): string | null {
	const field = card.agent_model ? fieldLabel(card.agent_model, card.agent_effort) : null;
	return field ?? detectRunWith(`${card.title}\n${body}`);
}

/**
 * A draft freezes its `> Run with:` line at card-creation time — usually before the model
 * dropdown is ever touched. When the card later reaches the agent list with an `agent_model`
 * field set, that field must win, or the frozen draft body ships with a stale line (or none at
 * all) and the runner falls back to auto — the "chose Opus, ran Sonnet" bug. Only an explicit
 * field reconciles the line; an auto card (no field) keeps whatever the body already has and
 * lets the runner's classifier decide.
 */
export function ensureRunWith(body: string, card: TaskCard): string {
	if (!card.agent_model) return body;
	const wanted = fieldLabel(card.agent_model, card.agent_effort);
	if (!wanted) return body;
	const line = `> Run with: ${wanted}`;
	const existing = /^> Run with:.*$/m;
	if (existing.test(body)) return body.replace(existing, line);
	return `${line}\n\n${body.replace(/^\s+/, '')}`;
}

/**
 * The `> Machine:` twin of {@link ensureRunWith}, for the same frozen-draft problem: the
 * machine is usually picked after the draft was written, so the field is set on the board
 * and the line is absent from the file — and the task runs on the Mac instead of Karel.
 *
 * Unlike the tier, this reconciles in *both* directions. A tier can also come from prose
 * (`detectRunWith`), so an auto card leaves the body alone; a machine only ever comes from
 * this field, so an auto card means the line must go — otherwise switching a card back to
 * Auto leaves a stale `> Machine: karel` behind and the task still runs on Karel.
 */
export function ensureMachine(body: string, card: TaskCard): string {
	const existing = /^> Machine:.*$\n?/m;
	const line = machineLine(card);

	if (!line) return existing.test(body) ? body.replace(existing, '') : body;
	if (existing.test(body)) return body.replace(existing, `${line}\n`);

	// Directly under the tier line when there is one, so the block stays together.
	const runWith = /^> Run with:.*$/m;
	if (runWith.test(body)) return body.replace(runWith, (m) => `${m}\n${line}`);
	return `${line}\n\n${body.replace(/^\s+/, '')}`;
}

/**
 * Swap the header line that starts with `start` for `line`, or drop it when `line` is null.
 * A tier or machine added on top of an older header leaves a blank line in it: closed here.
 */
function ensureLine(body: string, start: string, line: string | null): string {
	const head = /^(?:> (?:Run with|Machine|Sessions|Plan first).*\n+)*/.exec(body)?.[0] ?? '';
	const lines = head.split('\n').filter((l) => l && !l.startsWith(start));
	if (line) lines.push(line);
	const rest = body.slice(head.length).trimStart();
	return lines.length ? `${lines.join('\n')}\n\n${rest}` : rest;
}

/**
 * The `> Sessions:` and `> Plan first` twins of {@link ensureMachine}: both are usually set
 * after the draft was written, and going back to the default must drop the line.
 */
export const ensureSessions = (body: string, card: TaskCard) =>
	ensureLine(body, '> Sessions:', sessionsLine(card));
export const ensurePlanFirst = (body: string, card: TaskCard) =>
	ensureLine(body, PLAN_FIRST, planFirstLine(card));

/** The leading NNN of a task filename, or NaN. Issue numbers outgrow three digits. */
export const numberOf = (filename: string) =>
	Number.parseInt(/^(\d+)-/.exec(filename)?.[1] ?? '', 10);

/** Zero-padded to the three digits every existing file uses; wider numbers keep their width. */
const pad = (n: number) => String(n).padStart(3, '0');

/**
 * The GitHub issue number *is* the task number, so `#165` becomes `165-slug-TODO.md`
 * and every commit that names `#165` shows up on the issue. Falls back to highest+1
 * when the card has no issue, or when something already claimed that number.
 */
export function nextNumber(filenames: string[], issueNumber?: number | null): string {
	const used = filenames.map(numberOf).filter((n) => Number.isInteger(n));
	if (issueNumber && !used.includes(issueNumber)) return pad(issueNumber);
	return pad(Math.max(0, ...used) + 1);
}

/**
 * The `-TODO.md` path a draft becomes when its card reaches the agent list. A draft
 * written before its issue existed carries the wrong number; renumber it now, while
 * the file is being rewritten anyway.
 */
export function todoPathFor(draftPath: string, issueNumber?: number | null): string {
	// A `-BLOCKED.md` sent back to the agent list is re-queued under its own name.
	const todoPath = draftPath.replace(/(-BLOCKED)?\.md$/i, '-TODO.md');
	if (!issueNumber) return todoPath;
	const cut = todoPath.lastIndexOf('/') + 1;
	return todoPath.slice(0, cut) + todoPath.slice(cut).replace(/^\d+-/, `${pad(issueNumber)}-`);
}

/**
 * The line the runner reads to find the card again when the task is done. Without it a
 * finished task has nowhere to report: "no card id in 002-fixErrors-DONE.md".
 */
const cardLine = (card: TaskCard, moved: boolean) =>
	`_From Kanban card \`${card.id}\`${moved ? ', moved to the agent list' : ''}._`;

/**
 * Naming the issue in the file is what makes the agent end its commit subject with
 * `(#165)` — GitHub then links the commit onto the issue — and is what lets the runner
 * close the issue afterwards. The runner never guesses an issue number from the filename.
 */
function issueLine(card: TaskCard): string[] {
	const n = card.github_issue_number;
	return n ? [`_GitHub issue #${n} — end the commit subject with \`(#${n})\`._`, ''] : [];
}

/** Draft file written at card creation — no `-TODO` suffix, no "moved to agent list" note. */
export function buildDraftFile(card: TaskCard): string {
	const body = toText(card.content);
	const runWith = resolveRunWith(card, body);
	return [
		...header(card, runWith),
		`# ${card.title}`,
		'',
		'## Original Requirement',
		'',
		'[NEVER REMOVE]',
		'',
		body || '_(no description yet)_',
		'',
		cardLine(card, false),
		'',
		...issueLine(card)
	].join('\n');
}

/** Full task file written when a card reaches the agent list (or as fallback). */
export function buildTaskFile(card: TaskCard): string {
	const body = toText(card.content);
	const runWith = resolveRunWith(card, body);
	return [
		...header(card, runWith),
		`# ${card.title}`,
		'',
		'## Original Requirement',
		'',
		'[NEVER REMOVE]',
		'',
		body || '_(no description on the card)_',
		'',
		cardLine(card, true),
		'',
		...issueLine(card)
	].join('\n');
}

/**
 * A draft written before its card had these footers — every draft until now — becomes a
 * task file with no card id and no issue number, and the run that finishes it has nothing
 * to close. The draft's own text is never touched; the missing lines are appended.
 */
export function ensureFooter(body: string, card: TaskCard): string {
	const add: string[] = [];
	if (!new RegExp(`^_From Kanban card \`${card.id}\``, 'm').test(body))
		add.push(cardLine(card, true), '');
	if (card.github_issue_number && !/^_GitHub issue #/m.test(body)) add.push(...issueLine(card));
	return add.length ? `${body.replace(/\s+$/, '')}\n\n${add.join('\n')}` : body;
}

/** A repo keeps its task files in either `doc/todo/` or `.claude/todo/`. */
const TODO_DIR = '(?:doc|\\.claude)/todo';

export interface TaskFileRename {
	number: string;
	todoFile: string;
	doneFile: string;
}

/**
 * A pushed commit that removes `NNN-slug-TODO.md` and adds `NNN-slug-DONE.md` — or
 * `-BLOCKED.md`, the agent finishing its half and handing the rest to a human — is the
 * agent reporting the task over. Either pair moves the card to Review.
 */
export function findTaskFileRenames(commit: {
	added: string[];
	removed: string[];
}): TaskFileRename[] {
	const results: TaskFileRename[] = [];
	for (const removed of commit.removed) {
		const m = new RegExp(`${TODO_DIR}/(\\d{3,})-.*-TODO\\.md$`, 'i').exec(removed);
		if (!m) continue;
		const added = commit.added.find((f) =>
			new RegExp(`${TODO_DIR}/${m[1]}-.*-(DONE|BLOCKED)\\.md$`, 'i').test(f)
		);
		if (added) results.push({ number: m[1], todoFile: removed, doneFile: added });
	}
	return results;
}
