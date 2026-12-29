/** @file src/lib/utils/crypto.ts  */
import { env } from '$env/dynamic/private';
import crypto from 'crypto';
import type { EncryptedData } from '$lib/types/common';

const ALGORITHM = 'aes-256-gcm';
const SALT = 'github-token-salt';

// scrypt is slow on purpose: ~60 ms of CPU on the Worker, where Workers Free allows 10 a
// request. Run on every GitHub sync, it got other requests killed (#291). The key depends
// only on the secret, so derive it once per isolate.
let derived: { secret: string; key: Buffer } | undefined;

function getKey(): Buffer {
	const secret = env.SECRET_ENCRYPTION_KEY;
	if (!secret) {
		throw new Error('SECRET_ENCRYPTION_KEY is not defined');
	}
	if (derived?.secret !== secret) {
		derived = { secret, key: crypto.scryptSync(secret, SALT, 32) };
	}
	return derived.key;
}

export function encryptToken(text: string): string {
	const iv = crypto.randomBytes(16);
	const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);

	let encrypted = cipher.update(text, 'utf8', 'hex');
	encrypted += cipher.final('hex');

	const authTag = cipher.getAuthTag();

	const data: EncryptedData = {
		encrypted,
		iv: iv.toString('hex'),
		authTag: authTag.toString('hex')
	};

	return JSON.stringify(data);
}

export function decryptToken(encryptedData: string): string {
	const { encrypted, iv, authTag }: EncryptedData = JSON.parse(encryptedData);

	const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(iv, 'hex'));
	decipher.setAuthTag(Buffer.from(authTag, 'hex'));

	let decrypted = decipher.update(encrypted, 'hex', 'utf8');
	decrypted += decipher.final('utf8');

	return decrypted;
}
