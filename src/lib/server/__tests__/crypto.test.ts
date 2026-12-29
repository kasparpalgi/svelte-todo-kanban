/** @file src/lib/server/__tests__/crypto.test.ts */
import crypto from 'crypto';
import { describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ SECRET_ENCRYPTION_KEY: 'one' }));
vi.mock('$env/dynamic/private', () => ({ env }));

import { decryptToken, encryptToken } from '$lib/utils/crypto';

describe('token encryption', () => {
	it('derives the key once per secret: scrypt costs more than a whole request may (#291)', () => {
		const scrypt = vi.spyOn(crypto, 'scryptSync');
		const stored = encryptToken('gho_token');
		expect(decryptToken(stored)).toBe('gho_token');
		expect(decryptToken(stored)).toBe('gho_token');
		expect(scrypt).toHaveBeenCalledTimes(1);

		env.SECRET_ENCRYPTION_KEY = 'two';
		expect(() => decryptToken(stored)).toThrow();
		expect(scrypt).toHaveBeenCalledTimes(2);
	});
});
