/** @file src/lib/server/__tests__/taskfile.test.ts */
import { describe, it, expect } from 'vitest';
import {
	buildDraftFile,
	buildTaskFile,
	camelName,
	ensureFooter,
	ensureMachine,
	ensurePlanFirst,
	ensureSessions,
	ensureRunWith,
	findTaskFileRenames,
	nextNumber,
	runWithLabel,
	toText,
	todoPathFor
} from '../taskfile';

describe('camelName', () => {
	it('camel-cases the first four words', () => {
		expect(camelName('Fix the login redirect now')).toBe('fixTheLoginRedirect');
	});

	it('falls back when the title has no letters', () => {
		expect(camelName('!!! ???')).toBe('kanbanTask');
	});
});

describe('toText', () => {
	it('leaves plain text alone', () => {
		expect(toText('just a voice dump')).toBe('just a voice dump');
	});

	it('turns legacy editor HTML into markdown-ish text', () => {
		expect(toText('<p>Hello &amp; welcome</p><ul><li>one</li><li>two</li></ul>')).toBe(
			'Hello & welcome\n\n- one\n- two'
		);
	});

	it('passes markdown bodies through verbatim', () => {
		const md = '## Ship it\n\n- [ ] one\n- [x] two\n\n```ts\nconst a = 1;\n```';
		expect(toText(md)).toBe(md);
	});

	it('keeps inline HTML inside a markdown body', () => {
		expect(toText('press <kbd>Ctrl</kbd> to save')).toBe('press <kbd>Ctrl</kbd> to save');
	});

	it('handles an empty body', () => {
		expect(toText(null)).toBe('');
	});
});

describe('nextNumber', () => {
	it('starts at 001 in an empty folder', () => {
		expect(nextNumber([])).toBe('001');
	});

	it('takes one past the highest number, ignoring other files', () => {
		expect(nextNumber(['001-a-DONE.md', '014-b-TODO.md', 'README.md'])).toBe('015');
	});

	it('uses the GitHub issue number when the card has one', () => {
		expect(nextNumber(['166-x-DONE.md'], 165)).toBe('165');
	});

	it('keeps four-digit issue numbers whole', () => {
		expect(nextNumber([], 1042)).toBe('1042');
	});

	it('falls back to highest+1 when the issue number is already taken', () => {
		expect(nextNumber(['165-other-DONE.md', '166-x-TODO.md'], 165)).toBe('167');
	});
});

describe('todoPathFor', () => {
	it('renumbers a draft to its issue number', () => {
		expect(todoPathFor('.claude/todo/167-chromeExt.md', 165)).toBe(
			'.claude/todo/165-chromeExt-TODO.md'
		);
	});

	it('only adds -TODO when the card has no issue', () => {
		expect(todoPathFor('doc/todo/033-thing.md', null)).toBe('doc/todo/033-thing-TODO.md');
	});
});

describe('runWithLabel', () => {
	it('defaults to sonnet', () => {
		expect(runWithLabel('add a button')).toBe('Sonnet 5.6 / medium');
	});

	it('honours opus from explicit Run with:', () => {
		expect(runWithLabel('Run with: opus\nredesign auth')).toBe('Opus 5.6 / high');
	});

	it('honours opus 5 from explicit Run with:', () => {
		expect(runWithLabel('Run with: opus 5\nhard task')).toBe('Opus 5 / high');
	});

	it('honours opus 4.8 from explicit Run with:', () => {
		expect(runWithLabel('Run with: opus 4.8\nmedium hard task')).toBe('Opus 4.8 / high');
	});

	it('honours sonnet 4.6, with the family default effort', () => {
		expect(runWithLabel('Run with: sonnet 4.6\nsimple task')).toBe('Sonnet 4.6 / medium');
	});

	it('picks up a bare model name "Opus 4.8"', () => {
		expect(runWithLabel('Opus 4.8\nrefactor everything')).toBe('Opus 4.8 / high');
	});

	it('picks up a bare "haiku"', () => {
		expect(runWithLabel('haiku\nadd a label')).toBe('Haiku 4.5 / low');
	});

	it('honours an effort written after the slash', () => {
		expect(runWithLabel('Run with: opus 4.8 / xhigh\nhard task')).toBe('Opus 4.8 / xhigh');
	});

	it('caps Gemini at its highest effort, high', () => {
		expect(runWithLabel('Run with: gemini / xhigh\nsimple task')).toBe('Gemini 3.8 / high');
	});

	it('prefers an explicit Run with: over a model named earlier in prose', () => {
		expect(runWithLabel('rewrite the sonnet parser\nRun with: opus')).toBe('Opus 5.6 / high');
	});
});

describe('buildDraftFile', () => {
	it('produces a draft without the agent-list trailer', () => {
		const file = buildDraftFile({ id: 'abc', title: 'Ship it', content: '<p>Do <b>this</b></p>' });
		expect(file).not.toContain('> Run with:');
		expect(file).toContain('# Ship it');
		expect(file).toContain('[NEVER REMOVE]');
		expect(file).toContain('Do this');
		expect(file).not.toContain('agent list');
		expect(file).not.toContain('<p>');
	});

	it('uses a placeholder when the card has no description yet', () => {
		expect(buildDraftFile({ id: 'abc', title: 'Ship it' })).toContain('_(no description yet)_');
	});

	it('names the card so the runner can close the loop', () => {
		expect(buildDraftFile({ id: 'a1b2c3d4-0000-4000-8000-000000000000', title: 'x' })).toContain(
			'_From Kanban card `a1b2c3d4-0000-4000-8000-000000000000`._'
		);
	});

	it('omits the Run with line when the card is on auto', () => {
		expect(buildDraftFile({ id: 'abc', title: 'Ship it', content: 'add a button' })).not.toContain(
			'> Run with:'
		);
	});

	it('honours a hand-typed Run with line in the card body (back-compat)', () => {
		const file = buildDraftFile({ id: 'abc', title: 'Ship it', content: 'Run with: opus\ndo it' });
		expect(file).toContain('> Run with: Opus 5.6 / high');
	});

	it('prefers the agent_model/agent_effort fields over card prose', () => {
		const file = buildDraftFile({
			id: 'abc',
			title: 'Ship it',
			content: 'Run with: opus\ndo it',
			agent_model: 'haiku',
			agent_effort: 'low'
		});
		expect(file).toContain('> Run with: Haiku 4.5 / low');
	});

	it('writes the free Gemini tier from the card fields', () => {
		const file = buildDraftFile({
			id: 'abc',
			title: 'Ship it',
			agent_model: 'gemini-3.8',
			agent_effort: 'low'
		});
		expect(file).toContain('> Run with: Gemini 3.8 / low');
	});

	it('defaults effort to medium when only a model field is set', () => {
		const file = buildDraftFile({ id: 'abc', title: 'Ship it', agent_model: 'sonnet' });
		expect(file).toContain('> Run with: Sonnet 5.6 / medium');
	});
});

describe('buildTaskFile', () => {
	it('keeps the original requirement readable, not HTML', () => {
		const file = buildTaskFile({ id: 'abc', title: 'Ship it', content: '<p>Do <b>this</b></p>' });
		expect(file).not.toContain('> Run with:');
		expect(file).toContain('# Ship it');
		expect(file).toContain('[NEVER REMOVE]');
		expect(file).toContain('Do this');
		expect(file).not.toContain('<p>');
	});

	it('names the issue so the agent can reference it in the commit', () => {
		const file = buildTaskFile({ id: 'abc', title: 'Ship it', github_issue_number: 165 });
		expect(file).toContain('GitHub issue #165');
		expect(file).toContain('(#165)');
	});

	it('says nothing about an issue when the card has none', () => {
		expect(buildTaskFile({ id: 'abc', title: 'Ship it' })).not.toContain('GitHub issue');
	});

	it('says so when the card has no description', () => {
		expect(buildTaskFile({ id: 'abc', title: 'Ship it' })).toContain(
			'_(no description on the card)_'
		);
	});

	it('writes the field-based tier when the card names a model', () => {
		const file = buildTaskFile({
			id: 'abc',
			title: 'Ship it',
			agent_model: 'haiku',
			agent_effort: 'low'
		});
		expect(file).toContain('> Run with: Haiku 4.5 / low');
	});
});

describe('ensureFooter', () => {
	const CARD = { id: 'a1b2c3d4-0000-4000-8000-000000000000', title: 'x', github_issue_number: 2 };

	it('adds the card and issue lines a draft was written without', () => {
		const out = ensureFooter('# Fix errors\n\nnpm run check is red.\n', CARD);
		expect(out).toContain(`_From Kanban card \`${CARD.id}\`, moved to the agent list._`);
		expect(out).toContain('_GitHub issue #2');
		expect(out).toContain('npm run check is red.');
	});

	it('leaves a file that already has both alone', () => {
		const body = ensureFooter('# Fix errors\n', CARD);
		expect(ensureFooter(body, CARD)).toBe(body);
	});

	it('adds nothing but the card line when there is no issue', () => {
		const out = ensureFooter('# Fix errors\n', { ...CARD, github_issue_number: null });
		expect(out).toContain('_From Kanban card');
		expect(out).not.toContain('_GitHub issue');
	});
});

describe('ensureRunWith', () => {
	it('injects the model line a draft was frozen without (chose Opus, ran Sonnet bug)', () => {
		const body = '# Fix errors\n\nnpm run check is red.\n';
		const out = ensureRunWith(body, { id: 'abc', title: 'x', agent_model: 'opus-5' });
		expect(out).toBe('> Run with: Opus 5 / high\n\n# Fix errors\n\nnpm run check is red.\n');
	});

	it('overwrites a stale draft line when the field disagrees', () => {
		const body = '> Run with: Sonnet 5 / medium\n\n# Fix errors\n';
		const out = ensureRunWith(body, {
			id: 'abc',
			title: 'x',
			agent_model: 'opus-5',
			agent_effort: 'xhigh'
		});
		expect(out).toBe('> Run with: Opus 5 / xhigh\n\n# Fix errors\n');
		expect(out).not.toContain('Sonnet');
	});

	it('leaves an auto card (no field) untouched for the classifier', () => {
		const body = '# Fix errors\n';
		expect(ensureRunWith(body, { id: 'abc', title: 'x' })).toBe(body);
	});
});

describe('findTaskFileRenames', () => {
	it('pairs a TODO removal with the DONE file in .claude/todo', () => {
		expect(
			findTaskFileRenames({
				removed: ['.claude/todo/157-errors-TODO.md'],
				added: ['.claude/todo/157-errors-DONE.md']
			})
		).toEqual([
			{
				number: '157',
				todoFile: '.claude/todo/157-errors-TODO.md',
				doneFile: '.claude/todo/157-errors-DONE.md'
			}
		]);
	});

	it('still pairs files in doc/todo', () => {
		expect(
			findTaskFileRenames({
				removed: ['doc/todo/031-fix-TODO.md'],
				added: ['doc/todo/031-fix-DONE.md']
			})
		).toHaveLength(1);
	});

	it('treats a -BLOCKED rename as the task being over too', () => {
		expect(
			findTaskFileRenames({
				removed: ['.claude/todo/165-chromeExt-TODO.md'],
				added: ['.claude/todo/165-chromeExt-BLOCKED.md']
			})
		).toHaveLength(1);
	});

	it('ignores a removal with no matching DONE file', () => {
		expect(
			findTaskFileRenames({ removed: ['.claude/todo/160-dragNDropCrap-TODO.md'], added: [] })
		).toEqual([]);
	});
});

describe('machine line', () => {
	const card = { id: 'abc', title: 'Ship it', content: 'do it' };

	it('addresses the task to the machine the card names', () => {
		expect(buildTaskFile({ ...card, agent_machine: 'karel' })).toContain('> Machine: karel');
		expect(buildTaskFile({ ...card, agent_machine: 'dell' })).toContain('> Machine: dell');
		expect(buildTaskFile({ ...card, agent_machine: 'windows' })).toContain('> Machine: windows');
	});

	it('pins Sonnet 5.6 to its own version', () => {
		const file = buildTaskFile({ ...card, agent_model: 'sonnet-5.6' });
		expect(file.startsWith('> Run with: Sonnet 5.6 / medium\n')).toBe(true);
	});

	it('omits the line entirely on auto, so the default machine claims it', () => {
		expect(buildTaskFile(card)).not.toContain('> Machine:');
		expect(buildDraftFile(card)).not.toContain('> Machine:');
	});

	it('keeps the machine directly under the tier line', () => {
		const file = buildTaskFile({ ...card, agent_model: 'opus-5', agent_machine: 'karel' });
		expect(file.startsWith('> Run with: Opus 5 / high\n> Machine: karel\n\n# Ship it')).toBe(true);
	});

	it('stands alone when the card has no tier', () => {
		expect(
			buildDraftFile({ ...card, agent_machine: 'mac' }).startsWith('> Machine: mac\n\n#')
		).toBe(true);
	});

	it('slugs an odd spelling the way the runner does', () => {
		expect(buildTaskFile({ ...card, agent_machine: 'Karel Ubuntu' })).toContain(
			'> Machine: karel-ubuntu'
		);
	});
});

describe('ensureMachine', () => {
	it('injects the line a draft was frozen without', () => {
		const body = '# Fix errors\n\nnpm run check is red.\n';
		const out = ensureMachine(body, { id: 'abc', title: 'x', agent_machine: 'karel' });
		expect(out).toBe('> Machine: karel\n\n# Fix errors\n\nnpm run check is red.\n');
	});

	it('tucks the line under an existing tier line', () => {
		const body = '> Run with: Opus 5 / high\n\n# Fix errors\n';
		const out = ensureMachine(body, { id: 'abc', title: 'x', agent_machine: 'karel' });
		expect(out).toBe('> Run with: Opus 5 / high\n> Machine: karel\n\n# Fix errors\n');
	});

	it('overwrites a stale draft line when the field disagrees', () => {
		const body = '> Run with: Opus 5 / high\n> Machine: karel\n\n# Fix errors\n';
		const out = ensureMachine(body, { id: 'abc', title: 'x', agent_machine: 'mac' });
		expect(out).toBe('> Run with: Opus 5 / high\n> Machine: mac\n\n# Fix errors\n');
		expect(out).not.toContain('karel');
	});

	it('drops a stale line when the card went back to auto', () => {
		const body = '> Run with: Opus 5 / high\n> Machine: karel\n\n# Fix errors\n';
		const out = ensureMachine(body, { id: 'abc', title: 'x' });
		expect(out).toBe('> Run with: Opus 5 / high\n\n# Fix errors\n');
	});

	it('leaves an unaddressed auto card untouched', () => {
		const body = '# Fix errors\n';
		expect(ensureMachine(body, { id: 'abc', title: 'x' })).toBe(body);
	});
});

describe('ensurePlanFirst', () => {
	const card = { id: 'abc', title: 'x', agent_plan_first: true };

	it('adds the line under the header block', () => {
		const body = '> Run with: Opus 5 / high\n> Machine: dell\n\n# T\n';
		expect(ensurePlanFirst(body, card)).toBe(
			'> Run with: Opus 5 / high\n> Machine: dell\n> Plan first\n\n# T\n'
		);
	});

	it('opens a headerless file with it', () => {
		expect(ensurePlanFirst('\n# T\n', card)).toBe('> Plan first\n\n# T\n');
	});

	it('does not repeat it, and unticking the box drops it', () => {
		const body = '> Run with: Opus 5 / high\n> Plan first\n\n# T\n';
		expect(ensurePlanFirst(body, card)).toBe(body);
		expect(ensurePlanFirst(body, { id: 'abc', title: 'x' })).toBe(
			'> Run with: Opus 5 / high\n\n# T\n'
		);
	});

	it('ignores a quoted Run with line deep in the body', () => {
		const body = '# T\n\n> Run with: Sonnet 5 / medium\n';
		expect(ensurePlanFirst(body, card)).toBe(
			'> Plan first\n\n# T\n\n> Run with: Sonnet 5 / medium\n'
		);
	});
});

describe('todoPathFor a blocked file', () => {
	it('re-queues it under its own name', () => {
		expect(todoPathFor('doc/todo/070-plan-BLOCKED.md', 70)).toBe('doc/todo/070-plan-TODO.md');
	});
});

describe('> Sessions:', () => {
	const multi = { id: 'abc', title: 'x', agent_sessions: 'multi' };
	const possible = { ...multi, agent_sessions: 'possible' };

	it('is written for the two bigger sizes, and not for one session', () => {
		const file = (card: object) => buildTaskFile({ id: 'abc', title: 'x', ...card });
		expect(file(multi)).toMatch(/^> Sessions: multi\n\n# x/);
		expect(file({ ...possible, agent_model: 'opus-5.6', agent_plan_first: true })).toMatch(
			/^> Run with: Opus 5\.6 \/ high\n> Sessions: possibly multi\n> Plan first\n\n# x/
		);
		expect(file({ agent_sessions: null })).not.toContain('> Sessions:');
	});

	it('is reconciled on a draft: added, changed and dropped', () => {
		const body = '> Run with: Opus 5 / high\n\n# T\n';
		const queued = ensureSessions(body, multi);
		expect(queued).toBe('> Run with: Opus 5 / high\n> Sessions: multi\n\n# T\n');
		expect(ensureSessions(queued, multi)).toBe(queued);
		expect(ensureSessions(queued, possible)).toBe(
			'> Run with: Opus 5 / high\n> Sessions: possibly multi\n\n# T\n'
		);
		expect(ensureSessions(queued, { id: 'abc', title: 'x' })).toBe(body);
	});

	it('keeps the header one block, and leaves a line quoted in the body alone', () => {
		expect(ensureSessions('> Plan first\n\n# T\n', multi)).toBe(
			'> Plan first\n> Sessions: multi\n\n# T\n'
		);
		const quoted = '# T\n\n> Sessions: multi\n';
		expect(ensureSessions(quoted, { id: 'abc', title: 'x' })).toBe(quoted);
	});
});
