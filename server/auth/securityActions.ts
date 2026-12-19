import 'server-only';
import type { Connection } from 'mongoose';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { invalidateWorkspaceAuthCache } from '@/server/auth/guard';
import { getClearLockoutPatch } from '@/server/auth/securityPolicy';
import { revokeJtiPersistent, type SessionUser } from '@/server/auth/session';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import type {
  SecurityActionActor,
  SecurityActionDiffItem,
  SecurityActionPayload,
  SecurityActionRequestDoc,
  SecurityActionType,
} from '@/server/models/SecurityActionRequest';
import { getUserSessionModel } from '@/server/models/UserSession';

export function toSecurityActionActor(user: SessionUser): SecurityActionActor {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

export function buildSecurityActionPreviewDiff(
  actionType: SecurityActionType,
  target: Pick<
    AccountDoc,
    'role' | 'roleCodes' | 'lockedUntil' | 'failedLoginAttempts' | 'lockLevel' | 'mfa'
  >,
  payload: SecurityActionPayload
): SecurityActionDiffItem[] {
  switch (actionType) {
    case 'unlock_account':
      return [
        {
          field: 'lockedUntil',
          before: target.lockedUntil ? new Date(target.lockedUntil).toISOString() : 'unlocked',
          after: 'unlocked',
        },
        {
          field: 'failedLoginAttempts',
          before: String(target.failedLoginAttempts ?? 0),
          after: '0',
        },
        {
          field: 'lockLevel',
          before: String(target.lockLevel ?? 0),
          after: '0',
        },
      ];
    case 'reset_mfa':
      return [
        {
          field: 'mfa.enabled',
          before: target.mfa?.enabled ? 'enabled' : 'disabled',
          after: 'disabled (re-enrollment required)',
        },
        {
          field: 'mfa.recoveryCodes',
          before: String(target.mfa?.recoveryCodeHashes?.length ?? 0),
          after: '0',
        },
        {
          field: 'activeSessions',
          before: 'kept',
          after: payload.revokeSessions === false ? 'kept' : 'revoke all',
        },
      ];
    case 'reset_password':
      return [
        {
          field: 'passwordHash',
          before: 'current hash',
          after: 'new scrypt hash (staged)',
        },
        {
          field: 'lockout',
          before: target.lockedUntil ? 'locked' : 'unlocked',
          after: 'unlocked',
        },
        {
          field: 'activeSessions',
          before: 'kept',
          after: payload.revokeSessions === false ? 'kept' : 'revoke all',
        },
      ];
    case 'change_role':
      return [
        {
          field: 'role',
          before: target.role,
          after: payload.role ?? target.role,
        },
        {
          field: 'roleCodes',
          before: (target.roleCodes ?? []).join(', ') || 'none',
          after: (payload.roleCodes ?? []).join(', ') || 'none',
        },
        {
          field: 'activeSessions',
          before: 'kept',
          after: payload.revokeSessions === false ? 'kept' : 'revoke all',
        },
      ];
  }
}

export function evaluateSecurityActionApproval(
  actor: Pick<SessionUser, 'id' | 'role'>,
  request: Pick<
    SecurityActionRequestDoc,
    'status' | 'targetRole' | 'actionType' | 'payload' | 'requestedBy'
  >,
  decision: 'approve' | 'reject' | 'cancel'
): { allowed: boolean; status: number; code?: string; error?: string } {
  if (request.status !== 'pending') {
    return {
      allowed: false,
      status: 409,
      code: 'ALREADY_DECIDED',
      error: `Request is already ${request.status}.`,
    };
  }

  if (decision === 'cancel') {
    const isRequester = actor.id === request.requestedBy.id;
    if (!isRequester && actor.role !== 'root') {
      return {
        allowed: false,
        status: 403,
        code: 'CANCEL_FORBIDDEN',
        error: 'Only the requester or a root administrator can cancel this draft.',
      };
    }
    return { allowed: true, status: 200 };
  }

  if (actor.role !== 'root' && actor.role !== 'admin') {
    return {
      allowed: false,
      status: 403,
      code: 'REVIEW_FORBIDDEN',
      error: 'Only administrators can review security action requests.',
    };
  }

  const touchesRoot =
    request.targetRole === 'root' ||
    (request.actionType === 'change_role' && request.payload?.role === 'root');
  if (touchesRoot && actor.role !== 'root') {
    return {
      allowed: false,
      status: 403,
      code: 'ROOT_REQUIRED',
      error: 'Only root administrators can approve or reject actions affecting a root account.',
    };
  }

  if (decision === 'approve' && actor.id === request.requestedBy.id) {
    return {
      allowed: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      error: 'Dual-control policy: you cannot approve your own security action draft.',
    };
  }

  return { allowed: true, status: 200 };
}

export async function revokeAllAccountSessions(
  conn: Connection,
  accountId: string,
  revokedBy: string,
  reason: string
): Promise<number> {
  const UserSession = getUserSessionModel(conn);
  const now = new Date();
  const active = await UserSession.find({
    accountId,
    revokedAt: null,
    expiresAt: { $gt: now },
  })
    .select('jti expiresAt')
    .lean();

  let count = 0;
  for (const sess of active) {
    await revokeJtiPersistent(sess.jti, new Date(sess.expiresAt), revokedBy, reason);
    count += 1;
  }

  if (count > 0) {
    await UserSession.updateMany(
      { accountId, revokedAt: null },
      { $set: { revokedAt: now, revokedBy } }
    );
  }
  return count;
}

export async function executeSecurityActionRequest(
  conn: Connection,
  action: SecurityActionRequestDoc & { _id: { toString: () => string } },
  reviewer: SessionUser,
  requestId?: string
): Promise<{ ok: boolean; status: number; error?: string; revokedSessions: number }> {
  const Account = getAccountModel(conn);
  const target = (await Account.findById(action.targetAccountId).lean()) as
    | (AccountDoc & { _id: { toString: () => string } })
    | null;

  if (!target) {
    return { ok: false, status: 404, error: 'Target account no longer exists.', revokedSessions: 0 };
  }

  const shouldRevoke = action.payload?.revokeSessions !== false;
  let updateQuery: Record<string, unknown> = {};
  let revokedSessions = 0;

  if (action.actionType === 'unlock_account') {
    updateQuery = { $set: getClearLockoutPatch() };
  } else if (action.actionType === 'reset_mfa') {
    updateQuery = {
      $set: {
        'mfa.enabled': false,
        'mfa.recoveryCodeHashes': [],
      },
      $unset: {
        'mfa.secretEnc': 1,
        'mfa.pendingSecretEnc': 1,
        'mfa.enrolledAt': 1,
        'mfa.lastUsedStep': 1,
      },
    };
  } else if (action.actionType === 'reset_password') {
    const hash = action.payload?.passwordHash;
    if (!hash || typeof hash !== 'string') {
      return {
        ok: false,
        status: 400,
        error: 'Staged password hash is missing.',
        revokedSessions: 0,
      };
    }
    updateQuery = {
      $set: {
        passwordHash: hash,
        ...getClearLockoutPatch(),
      },
    };
  } else if (action.actionType === 'change_role') {
    const nextRole = action.payload?.role;
    if (!nextRole) {
      return { ok: false, status: 400, error: 'Target role is missing.', revokedSessions: 0 };
    }
    if (target.role === 'root' && target.active && nextRole !== 'root') {
      const otherActiveRoots = await Account.countDocuments({
        _id: { $ne: target._id },
        role: 'root',
        active: true,
      });
      if (otherActiveRoots === 0) {
        return {
          ok: false,
          status: 409,
          error: 'Cannot demote the last active root account.',
          revokedSessions: 0,
        };
      }
    }
    if (
      target.role === 'admin' &&
      target.active &&
      nextRole !== 'admin' &&
      nextRole !== 'root'
    ) {
      const otherActiveAdmins = await Account.countDocuments({
        _id: { $ne: target._id },
        role: { $in: ['root', 'admin'] },
        active: true,
      });
      if (otherActiveAdmins === 0) {
        return {
          ok: false,
          status: 409,
          error: 'Cannot demote the last active administrator account.',
          revokedSessions: 0,
        };
      }
    }
    updateQuery = {
      $set: {
        role: nextRole,
        roleCodes: Array.isArray(action.payload?.roleCodes)
          ? Array.from(new Set(action.payload.roleCodes.map((c) => c.trim().toLowerCase()).filter(Boolean)))
          : [],
      },
    };
  }

  await Account.updateOne({ _id: target._id }, updateQuery);
  invalidateWorkspaceAuthCache();

  if (action.actionType !== 'unlock_account' && shouldRevoke) {
    revokedSessions = await revokeAllAccountSessions(
      conn,
      target._id.toString(),
      reviewer.email,
      `security_action:${action.actionType}`
    );
  }

  await recordAuditLog(conn, {
    user: reviewer,
    module: 'accounts',
    action: `security_action_${action.actionType}`,
    targetCode: target.linkedEntityCode || target.email,
    summary: `Approved & executed ${action.actionType} on ${target.email} (requested by ${action.requestedBy.email}, revokedSessions=${revokedSessions})`,
    severity: 'critical',
    requestId,
  });

  return { ok: true, status: 200, revokedSessions };
}
