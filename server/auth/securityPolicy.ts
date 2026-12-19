import 'server-only';
import type { MfaEnforcementPolicy, SecurityPolicyConfig } from '@/lib/systemConfig';
import type { AccountRole } from '@/server/policies/permissions';

export const DEFAULT_SECURITY_POLICY: SecurityPolicyConfig = {
  mfaEnforcement: 'off',
  maxFailedAttempts: 5,
  baseLockMinutes: 15,
};

const MAX_LOCK_MINUTES = 24 * 60; // 24 hours cap for escalating backoff

export function normalizeSecurityPolicy(
  raw?: Partial<SecurityPolicyConfig> | null
): SecurityPolicyConfig {
  const enforcement: MfaEnforcementPolicy =
    raw?.mfaEnforcement === 'privileged' || raw?.mfaEnforcement === 'all_staff'
      ? raw.mfaEnforcement
      : 'off';

  const maxFailedAttempts =
    typeof raw?.maxFailedAttempts === 'number' && Number.isFinite(raw.maxFailedAttempts)
      ? Math.max(3, Math.min(15, Math.round(raw.maxFailedAttempts)))
      : DEFAULT_SECURITY_POLICY.maxFailedAttempts;

  const baseLockMinutes =
    typeof raw?.baseLockMinutes === 'number' && Number.isFinite(raw.baseLockMinutes)
      ? Math.max(5, Math.min(120, Math.round(raw.baseLockMinutes)))
      : DEFAULT_SECURITY_POLICY.baseLockMinutes;

  return {
    mfaEnforcement: enforcement,
    maxFailedAttempts,
    baseLockMinutes,
  };
}

export function isMfaRequiredForRole(
  role: AccountRole,
  policy: SecurityPolicyConfig
): boolean {
  if (policy.mfaEnforcement === 'off') return false;
  if (policy.mfaEnforcement === 'privileged') {
    return role === 'root' || role === 'admin';
  }
  return role === 'root' || role === 'admin' || role === 'staff';
}

export function isAccountLocked(
  account: { lockedUntil?: Date | string | null },
  nowMs = Date.now()
): { locked: boolean; retryAfterSec: number; lockedUntilIso: string | null } {
  if (!account.lockedUntil) {
    return { locked: false, retryAfterSec: 0, lockedUntilIso: null };
  }
  const untilMs = new Date(account.lockedUntil).getTime();
  if (!Number.isFinite(untilMs) || untilMs <= nowMs) {
    return { locked: false, retryAfterSec: 0, lockedUntilIso: null };
  }
  return {
    locked: true,
    retryAfterSec: Math.max(1, Math.ceil((untilMs - nowMs) / 1000)),
    lockedUntilIso: new Date(untilMs).toISOString(),
  };
}

/**
 * Computes the next failed-login state with escalating lockout duration:
 * e.g. with 5 max attempts & 15m base:
 *   - 5th fail -> level 1 -> 15 min
 *   - next 5 fails -> level 2 -> 30 min
 *   - next 5 fails -> level 3 -> 60 min (capped at 24h)
 */
export function computeLockoutFailureState(
  current: { failedLoginAttempts?: number; lockLevel?: number },
  policy: SecurityPolicyConfig,
  nowMs = Date.now()
): {
  triggeredLock: boolean;
  failedLoginAttempts: number;
  lockLevel: number;
  lockedUntil: Date | null;
  lockDurationMinutes: number;
  attemptsRemaining: number;
} {
  const normalized = normalizeSecurityPolicy(policy);
  const prevAttempts = Math.max(0, Number(current.failedLoginAttempts ?? 0));
  const prevLevel = Math.max(0, Number(current.lockLevel ?? 0));
  const nextAttempts = prevAttempts + 1;

  if (nextAttempts >= normalized.maxFailedAttempts) {
    const nextLevel = prevLevel + 1;
    const rawDuration = normalized.baseLockMinutes * 2 ** (nextLevel - 1);
    const lockDurationMinutes = Math.min(MAX_LOCK_MINUTES, rawDuration);
    return {
      triggeredLock: true,
      failedLoginAttempts: 0,
      lockLevel: nextLevel,
      lockedUntil: new Date(nowMs + lockDurationMinutes * 60 * 1000),
      lockDurationMinutes,
      attemptsRemaining: 0,
    };
  }

  return {
    triggeredLock: false,
    failedLoginAttempts: nextAttempts,
    lockLevel: prevLevel,
    lockedUntil: null,
    lockDurationMinutes: 0,
    attemptsRemaining: Math.max(0, normalized.maxFailedAttempts - nextAttempts),
  };
}

export function getClearLockoutPatch(): {
  failedLoginAttempts: number;
  lockLevel: number;
  lockedUntil: null;
  lastFailedLoginAt: null;
} {
  return {
    failedLoginAttempts: 0,
    lockLevel: 0,
    lockedUntil: null,
    lastFailedLoginAt: null,
  };
}
