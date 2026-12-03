import 'server-only';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = 'scrypt';

// Precomputed dummy hash used to equalize timing when an identifier is not found.
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH =
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';

/**
 * Hashes a plaintext password using Node crypto.scrypt with a random 16-byte salt.
 */
export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(plain, salt, SCRYPT_KEYLEN)) as Buffer;
  return `${SCRYPT_PREFIX}$${salt}$${derived.toString('hex')}`;
}

/**
 * Verifies a candidate password against a stored scrypt hash in constant time.
 */
export async function verifyPassword(plain: string, storedHash: string | null | undefined): Promise<boolean> {
  if (!plain || !storedHash) {
    await scryptAsync(plain || 'invalid', DUMMY_SALT, SCRYPT_KEYLEN);
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    await scryptAsync(plain, DUMMY_SALT, SCRYPT_KEYLEN);
    return false;
  }

  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) {
    await scryptAsync(plain, DUMMY_SALT, SCRYPT_KEYLEN);
    return false;
  }

  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const derived = (await scryptAsync(plain, salt, expected.length || SCRYPT_KEYLEN)) as Buffer;
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    await scryptAsync(plain, DUMMY_SALT, SCRYPT_KEYLEN);
    return false;
  }
}

export async function dummyVerifyPassword(plain: string): Promise<void> {
  try {
    const derived = (await scryptAsync(plain || 'dummy', DUMMY_SALT, SCRYPT_KEYLEN)) as Buffer;
    const expected = Buffer.from(DUMMY_HASH, 'hex');
    if (derived.length === expected.length) {
      crypto.timingSafeEqual(derived, expected);
    }
  } catch {
    // Timing mitigation only
  }
}
