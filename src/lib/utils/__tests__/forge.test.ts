/** @file src/lib/utils/__tests__/forge.test.ts */
import { describe, it, expect } from 'vitest';
import { fileUrl, githubOnly, hostedRepo, isGithubRepo, isHostedRepo } from '../forge';

describe('forge', () => {
	it('tells a GitHub repo from a hosted one', () => {
		expect(isGithubRepo('acme/app')).toBe(true);
		expect(isGithubRepo('git.example.com/acme/app')).toBe(false);
		expect(isHostedRepo('git.example.com/acme/app')).toBe(true);
		expect(isHostedRepo('acme/app')).toBe(false);
	});

	it('reads a pasted repo URL', () => {
		expect(hostedRepo('https://Gitea.example.ts.net/codenew/horario.git')).toBe(
			'gitea.example.ts.net/codenew/horario'
		);
		expect(hostedRepo('gitea.example.ts.net/codenew/horario/')).toBe(
			'gitea.example.ts.net/codenew/horario'
		);
		expect(hostedRepo('codenew/horario')).toBeNull();
	});

	it('links a file on either host', () => {
		expect(fileUrl('acme/app', 'doc/todo/1-x-TODO.md')).toBe(
			'https://github.com/acme/app/blob/main/doc/todo/1-x-TODO.md'
		);
		expect(fileUrl('g.example.com/acme/app', 'doc/a.md')).toBe(
			'https://g.example.com/acme/app/src/branch/main/doc/a.md'
		);
	});

	it('keeps a hosted board out of the GitHub calls', () => {
		expect(githubOnly('{"owner":"a","repo":"b"}')).toBe('{"owner":"a","repo":"b"}');
		expect(githubOnly('{"host":"g.example.com","owner":"a","repo":"b"}')).toBeNull();
		expect(githubOnly(null)).toBeNull();
	});
});
