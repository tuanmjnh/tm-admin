import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type AuditModule =
  | 'orders'
  | 'products'
  | 'finance'
  | 'content'
  | 'menus'
  | 'staff'
  | 'accounts'
  | 'inquiries'
  | 'settings'
  | 'data';

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogDoc {
  module: AuditModule;
  action: string;
  summary: string;
  actor: string;
  actorId?: string;
  requestId?: string;
  targetCode: string;
  severity: AuditSeverity;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDoc>(
  {
    module: {
      type: String,
      enum: [
        'orders',
        'products',
        'finance',
        'content',
        'menus',
        'staff',
        'accounts',
        'inquiries',
        'settings',
        'data',
      ],
      required: true,
      index: true,
    },
    action: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    actor: { type: String, default: 'System', trim: true },
    actorId: { type: String, default: '', trim: true, index: true },
    requestId: { type: String, default: '', trim: true },
    targetCode: { type: String, default: '', trim: true },
    severity: {
      type: String,
      enum: ['info', 'warning', 'critical'],
      default: 'info',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'audit_logs',
  }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ severity: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });

export function getAuditLogModel(conn: Connection): Model<AuditLogDoc> {
  return (
    (conn.models.AuditLog as Model<AuditLogDoc>) ||
    conn.model<AuditLogDoc>('AuditLog', auditLogSchema)
  );
}

const VALID_MODULES = new Set<AuditModule>([
  'orders',
  'products',
  'finance',
  'content',
  'menus',
  'staff',
  'accounts',
  'inquiries',
  'settings',
  'data',
]);

function normalizeAuditModule(rawModule: unknown, resourceType: unknown): AuditModule {
  if (typeof rawModule === 'string' && VALID_MODULES.has(rawModule as AuditModule)) {
    return rawModule as AuditModule;
  }
  const rt = typeof resourceType === 'string' ? resourceType.toLowerCase() : '';
  if (rt.includes('order')) return 'orders';
  if (rt.includes('product') || rt.includes('item') || rt.includes('catalog')) return 'products';
  if (rt.includes('finance') || rt.includes('payment')) return 'finance';
  if (rt.includes('menu')) return 'menus';
  if (rt.includes('account') || rt.includes('session')) return 'accounts';
  if (rt.includes('inquir')) return 'inquiries';
  if (rt.includes('staff') || rt.includes('user')) return 'staff';
  if (rt.includes('content') || rt.includes('post') || rt.includes('page') || rt.includes('category')) {
    return 'content';
  }
  if (rt.includes('data') || rt.includes('import') || rt.includes('export')) return 'data';
  return 'settings';
}

function normalizeAuditActor(rawActor: unknown): string {
  if (typeof rawActor === 'string') {
    return rawActor.trim() || 'Minh Tuấn';
  }
  if (rawActor && typeof rawActor === 'object') {
    const obj = rawActor as { name?: unknown; email?: unknown; id?: unknown };
    const candidate = obj.name || obj.email || obj.id;
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return 'System';
}

export function serializeAuditLog(
  doc: AuditLogDoc & { _id: { toString: () => string } }
) {
  const raw = doc as unknown as Record<string, unknown>;
  const d = doc.createdAt ? new Date(doc.createdAt) : new Date();
  const timestamp = Number.isNaN(d.getTime())
    ? '25/11/2026 · 10:00'
    : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  const auditModule = normalizeAuditModule(raw.module, raw.resourceType);
  const action = typeof raw.action === 'string' && raw.action.trim() ? raw.action.trim() : 'update';
  const targetCode =
    typeof raw.targetCode === 'string' && raw.targetCode
      ? raw.targetCode
      : typeof raw.resourceKey === 'string' && raw.resourceKey
        ? raw.resourceKey
        : typeof raw.resourceId === 'string'
          ? raw.resourceId
          : '';

  let summary = typeof raw.summary === 'string' ? raw.summary : '';
  if (!summary) {
    const rt = typeof raw.resourceType === 'string' ? raw.resourceType : auditModule;
    const fromS = typeof raw.fromStatus === 'string' ? raw.fromStatus : '';
    const toS = typeof raw.toStatus === 'string' ? raw.toStatus : '';
    const changed = Array.isArray(raw.changedFields)
      ? raw.changedFields.filter((f): f is string => typeof f === 'string').join(', ')
      : '';
    if (fromS && toS && fromS !== toS) {
      summary = `${rt}: ${fromS} → ${toS}`;
    } else if (changed) {
      summary = `${rt} (${changed})`;
    } else {
      summary = targetCode ? `${rt}: ${targetCode}` : rt;
    }
  }

  const rawSev = raw.severity;
  const severity: AuditSeverity =
    rawSev === 'warning' || rawSev === 'critical' ? rawSev : 'info';

  return {
    id: doc._id.toString(),
    module: auditModule,
    action,
    summary,
    actor: normalizeAuditActor(raw.actor),
    actorId: typeof raw.actorId === 'string' ? raw.actorId : '',
    requestId: typeof raw.requestId === 'string' ? raw.requestId : '',
    targetCode,
    severity,
    createdAt: timestamp,
  };
}
