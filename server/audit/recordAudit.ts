import 'server-only';
import type { Connection } from 'mongoose';
import type { SessionUser } from '@/server/auth/session';
import {
  getAuditLogModel,
  type AuditModule,
  type AuditSeverity,
} from '@/server/models/AuditLog';

export interface RecordAuditParams {
  user?: Pick<SessionUser, 'id' | 'displayName' | 'email'> | null;
  actorFallback?: string;
  module: AuditModule;
  action: string;
  summary: string;
  targetCode?: string;
  severity?: AuditSeverity;
  requestId?: string;
}

/**
 * Unified non-blocking AuditLog writer that attributes every mutation to both
 * `actorId` (Account ObjectId string) and human-readable `actor` display name (S-09 / S-10).
 */
export async function recordAuditLog(
  conn: Connection | null,
  params: RecordAuditParams
): Promise<void> {
  if (!conn) return;
  try {
    const AuditLog = getAuditLogModel(conn);
    const actor =
      params.user?.displayName?.trim() ||
      params.user?.email?.trim() ||
      params.actorFallback?.trim() ||
      'System';
    await AuditLog.create({
      module: params.module,
      action: params.action,
      summary: params.summary,
      actor,
      actorId: params.user?.id ?? '',
      requestId: params.requestId ?? '',
      targetCode: params.targetCode ?? '',
      severity: params.severity ?? 'info',
    });
  } catch {
    // Non-blocking audit persistence; never fail primary business mutation on audit write error.
  }
}
