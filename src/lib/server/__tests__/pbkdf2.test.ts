/** @file src/lib/server/__tests__/pbkdf2.test.ts */
import { describe, it, expect } from 'vitest';
import { checkPbkdf2, hashPbkdf2, isPbkdf2 } from '../pbkdf2';

const bcrypt = '$2b$10$abcdefghijklmnopqrstuv';

describe('pbkdf2', () => {
	it('round-trips and rejects a wrong password', async () => {
		const hash = await hashPbkdf2('secret', 1_000);
		expect(hash).toMatch(/^pbkdf2\$1000\$[^$]+\$[^$]+$/);
		expect(isPbkdf2(hash)).toBe(true);
		expect(await checkPbkdf2('secret', hash)).toBe(true);
		expect(await checkPbkdf2('Secret', hash)).toBe(false);
	});

	it('salts every hash and never matches a malformed one', async () => {
		expect(await hashPbkdf2('a', 1_000)).not.toBe(await hashPbkdf2('a', 1_000));
		expect(await checkPbkdf2('a', 'pbkdf2$x$y$z')).toBe(false);
		expect(await checkPbkdf2('a', 'pbkdf2$1000$')).toBe(false);
		expect(isPbkdf2(bcrypt)).toBe(false);
	});
});
