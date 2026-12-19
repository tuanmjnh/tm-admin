import 'server-only';
import crypto from 'node:crypto';
import type { Connection } from 'mongoose';
import type { NextRequest } from 'next/server';
import type { PasskeyCredentialSummary } from '@tuanmjnh/tm-auth';
import {
  getPasskeyChallengeModel,
  type PasskeyChallengeDoc,
  type PasskeyChallengePurpose,
} from '@/server/models/PasskeyChallenge';
import type { PasskeyCredentialDoc } from '@/server/models/PasskeyCredential';

export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface WebAuthnRpConfig {
  rpID: string;
  rpName: string;
  expectedOrigins: string[];
}

function stripPort(host: string): string {
  const trimmed = host.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const closeIdx = trimmed.indexOf(']');
    return closeIdx >= 0 ? trimmed.slice(1, closeIdx) : trimmed;
  }
  return trimmed.split(':')[0] || trimmed;
}

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves WebAuthn RP ID, human-readable RP name, and allowed origins from explicit
 * environment configuration or safe forwarded request headers. Never trusts wildcard origins.
 */
export function resolveWebAuthnRpConfig(req: NextRequest): WebAuthnRpConfig {
  const rpName = (process.env.NEXT_PUBLIC_APP_NAME || 'TM-Admin').trim() || 'TM-Admin';

  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const hostHeader = req.headers.get('host')?.split(',')[0]?.trim();
  const requestHost = forwardedHost || hostHeader || req.nextUrl?.host || 'localhost:3000';

  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const reqOriginHeader = req.headers.get('origin')?.trim();
  const proto =
    forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : reqOriginHeader?.startsWith('https://')
        ? 'https'
        : req.nextUrl?.protocol === 'https:'
          ? 'https'
          : stripPort(requestHost) === 'localhost' || stripPort(requestHost) === '127.0.0.1'
            ? 'http'
            : 'https';

  const derivedOrigin = normalizeOrigin(`${proto}://${requestHost}`);
  const envOriginList = (process.env.WEBAUTHN_ORIGIN || '')
    .split(',')
    .map(normalizeOrigin)
    .filter((v): v is string => Boolean(v));

  const expectedOrigins = Array.from(
    new Set([...envOriginList, ...(derivedOrigin ? [derivedOrigin] : [])])
  );

  const envRpId = process.env.WEBAUTHN_RP_ID?.trim().toLowerCase();
  const rpID = envRpId || stripPort(requestHost);

  return { rpID, rpName, expectedOrigins };
}

/**
 * Converts a stored PasskeyCredential document into `@tuanmjnh/tm-auth`'s canonical
 * `PasskeyCredentialSummary`. Strictly omits raw `publicKey` and `aaguid` internals.
 */
export function toPasskeySummary(
  doc: PasskeyCredentialDoc & { _id: { toString: () => string } }
): PasskeyCredentialSummary {
  return {
    id: doc._id.toString(),
    credentialId: doc.credentialId,
    name: doc.name || 'Passkey',
    deviceType: doc.deviceType || 'multiDevice',
    backedUp: Boolean(doc.backedUp),
    transports: Array.isArray(doc.transports) ? doc.transports : [],
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt).toISOString() : null,
  };
}

export async function createPasskeyChallenge(
  conn: Connection,
  params: {
    purpose: PasskeyChallengePurpose;
    challenge: string;
    accountId?: string | null;
    nowMs?: number;
  }
): Promise<{ challengeId: string; expiresAt: Date }> {
  const challengeId = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date((params.nowMs ?? Date.now()) + PASSKEY_CHALLENGE_TTL_MS);
  const PasskeyChallenge = getPasskeyChallengeModel(conn);

  await PasskeyChallenge.create({
    challengeId,
    challenge: params.challenge,
    purpose: params.purpose,
    accountId: params.accountId ?? null,
    usedAt: null,
    expiresAt,
  });

  return { challengeId, expiresAt };
}

/**
 * Atomically marks a challenge as used so a signed WebAuthn assertion/attestation
 * can never be replayed concurrently or twice.
 */
export async function consumePasskeyChallenge(
  conn: Connection,
  params: {
    challengeId: string;
    purpose: PasskeyChallengePurpose;
    accountId?: string | null;
    nowMs?: number;
  }
): Promise<PasskeyChallengeDoc | null> {
  if (!params.challengeId) return null;
  const now = new Date(params.nowMs ?? Date.now());
  const PasskeyChallenge = getPasskeyChallengeModel(conn);

  const filter: Record<string, unknown> = {
    challengeId: params.challengeId,
    purpose: params.purpose,
    usedAt: null,
    expiresAt: { $gt: now },
  };
  if (params.purpose === 'register') {
    if (!params.accountId) return null;
    filter.accountId = params.accountId;
  }

  return (await PasskeyChallenge.findOneAndUpdate(
    filter,
    { $set: { usedAt: now } },
    { new: false }
  ).lean()) as PasskeyChallengeDoc | null;
}

export function sanitizePasskeyLabel(raw: string | undefined): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 80);
  return cleaned || 'Passkey';
}
