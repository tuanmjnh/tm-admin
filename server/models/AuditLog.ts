import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type AuditModule =
  | 'orders'
  | 'products'
  | 'finance'
  | 'content'
  | 'menus'
  | 'staff'
  | 'settings';

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogDoc {
  module: AuditModule;
  action: string;
  summary: string;
  actor: string;
  targetCode: string;
  severity: AuditSeverity;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDoc>(
  {
    module: {
      type: String,
      enum: ['orders', 'products', 'finance', 'content', 'menus', 'staff', 'settings'],
      required: true,
      index: true,
    },
    action: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    actor: { type: String, default: 'Minh Tuấn', trim: true },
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

export function getAuditLogModel(conn: Connection): Model<AuditLogDoc> {
  return (
    (conn.models.AuditLog as Model<AuditLogDoc>) ||
    conn.model<AuditLogDoc>('AuditLog', auditLogSchema)
  );
}

export function serializeAuditLog(
  doc: AuditLogDoc & { _id: { toString: () => string } }
) {
  const d = doc.createdAt ? new Date(doc.createdAt) : new Date();
  const timestamp = Number.isNaN(d.getTime())
    ? '25/11/2026 · 10:00'
    : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return {
    id: doc._id.toString(),
    module: doc.module,
    action: doc.action,
    summary: doc.summary,
    actor: doc.actor ?? 'Minh Tuấn',
    targetCode: doc.targetCode ?? '',
    severity: doc.severity ?? 'info',
    createdAt: timestamp,
  };
}
