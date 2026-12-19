import 'server-only';
import crypto from 'node:crypto';
import {
  buildOtpAuthUri as tmBuildOtpAuthUri,
  computeTotpCode as tmComputeTotpCode,
  consumeRecoveryCode as tmConsumeRecoveryCode,
  decodeBase32 as tmDecodeBase32,
  encodeBase32 as tmEncodeBase32,
  generateRecoveryCodes as tmGenerateRecoveryCodes,
  generateTotpSecret as tmGenerateTotpSecret,
  hashRecoveryCode as tmHashRecoveryCode,
  verifyTotpCode as tmVerifyTotpCode,
} from '@tuanmjnh/tm-auth/totp';

export const TOTP_PERIOD_SEC = 30;
export const TOTP_DIGITS = 6;
export const RECOVERY_CODE_COUNT = 8;

export function encodeBase32(buf: Buffer | Uint8Array): string {
  return tmEncodeBase32(buf);
}

export function decodeBase32(raw: string): Buffer {
  return Buffer.from(tmDecodeBase32(raw));
}

/** Generates a 160-bit RFC 6238-compatible base32 TOTP secret via `@tuanmjnh/tm-auth/totp`. */
export function generateTotpSecret(byteLength = 20): string {
  return tmGenerateTotpSecret(byteLength);
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountEmail: string;
  issuer?: string;
}): string {
  const issuer = (params.issuer || 'TM-Admin').trim() || 'TM-Admin';
  return tmBuildOtpAuthUri({
    secret: params.secret,
    accountName: params.accountEmail.trim().toLowerCase(),
    issuer,
    digits: TOTP_DIGITS,
    periodSeconds: TOTP_PERIOD_SEC,
  });
}

export async function computeTotpCode(
  secretBase32: string,
  unixTimeMs = Date.now(),
  stepOffset = 0
): Promise<{ code: string; step: number }> {
  const step = Math.floor(unixTimeMs / 1000 / TOTP_PERIOD_SEC) + stepOffset;
  const code = await tmComputeTotpCode(secretBase32, {
    counter: Math.max(0, step),
    periodSeconds: TOTP_PERIOD_SEC,
    digits: TOTP_DIGITS,
  });
  return { code, step };
}

/**
 * Verifies a 6-digit TOTP token via `@tuanmjnh/tm-auth/totp` with ±windowSteps drift
 * tolerance and replay rejection against the last accepted time step.
 */
export async function verifyTotpCode(
  secretBase32: string,
  inputCode: string,
  options?: {
    unixTimeMs?: number;
    windowSteps?: number;
    lastUsedStep?: number;
  }
): Promise<{ valid: boolean; step?: number; replayed?: boolean }> {
  try {
    const result = await tmVerifyTotpCode({
      secret: secretBase32,
      code: inputCode,
      nowMs: options?.unixTimeMs ?? Date.now(),
      windowSteps: options?.windowSteps ?? 1,
      periodSeconds: TOTP_PERIOD_SEC,
      digits: TOTP_DIGITS,
      lastUsedStep: options?.lastUsedStep ?? null,
    });
    return {
      valid: result.valid,
      step: result.step,
      replayed: result.reason === 'replayed',
    };
  } catch {
    return { valid: false };
  }
}

function normalizeRecoveryCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Legacy domain-prefixed hash kept strictly so pre-0.2.0 enrolled recovery codes keep working. */
export function hashLegacyRecoveryCode(raw: string): string {
  const normalized = normalizeRecoveryCode(raw);
  return crypto
    .createHash('sha256')
    .update(`tm-admin:recovery-code:v1:${normalized}`)
    .digest('hex');
}

export async function hashRecoveryCode(raw: string): Promise<string> {
  return tmHashRecoveryCode(raw);
}

/** Generates human-friendly one-time recovery codes via `@tuanmjnh/tm-auth/totp` (`XXXXX-XXXXX`). */
export async function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): Promise<{
  plainCodes: string[];
  hashes: string[];
}> {
  const plainCodes = tmGenerateRecoveryCodes(count);
  const hashes = await Promise.all(plainCodes.map((code) => tmHashRecoveryCode(code)));
  return { plainCodes, hashes };
}

/**
 * Checks a candidate recovery code against stored SHA-256 hashes (canonical `@tuanmjnh/tm-auth/totp`
 * format first, then legacy `tm-admin:recovery-code:v1:` fallback) using constant-time comparison
 * and returns the remaining unused hashes if matched.
 */
export async function consumeRecoveryCode(
  storedHashes: readonly string[] | undefined,
  candidate: string
): Promise<{ valid: boolean; remainingHashes: string[] }> {
  const normalized = normalizeRecoveryCode(candidate);
  const existing = Array.isArray(storedHashes) ? [...storedHashes] : [];
  if (normalized.length < 6 || existing.length === 0) {
    return { valid: false, remainingHashes: existing };
  }

  const canonical = await tmConsumeRecoveryCode(candidate, existing);
  if (canonical.matched) {
    return { valid: true, remainingHashes: canonical.remaining };
  }

  // Backwards-compatible fallback for hashes stored prior to @tuanmjnh/tm-auth@0.2.0
  const legacyBuf = Buffer.from(hashLegacyRecoveryCode(normalized), 'hex');
  let matchedIndex = -1;
  for (let i = 0; i < existing.length; i += 1) {
    const stored = existing[i];
    if (typeof stored !== 'string' || stored.length !== 64) continue;
    const storedBuf = Buffer.from(stored, 'hex');
    if (
      storedBuf.length === legacyBuf.length &&
      crypto.timingSafeEqual(storedBuf, legacyBuf)
    ) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return { valid: false, remainingHashes: existing };
  }

  existing.splice(matchedIndex, 1);
  return { valid: true, remainingHashes: existing };
}
