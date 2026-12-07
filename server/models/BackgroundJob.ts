import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type BackgroundJobType =
  | 'export_orders'
  | 'export_finance'
  | 'export_inventory'
  | 'export_stock_movements'
  | 'snapshot_backup';

export type BackgroundJobStatus = 'queued' | 'running' | 'completed' | 'failed';
export type BackgroundJobTrigger = 'manual' | 'scheduled';

export interface BackgroundJobDoc {
  _id: string;
  jobCode: string;
  type: BackgroundJobType;
  status: BackgroundJobStatus;
  progress: number;
  processedRows: number;
  totalRows: number;
  filters: Record<string, unknown>;
  fileName: string;
  mimeType: string;
  content: string;
  byteSize: number;
  sha256: string;
  summary: string;
  error: string;
  trigger: BackgroundJobTrigger;
  createdById: string;
  createdByName: string;
  startedAt: Date | null;
  completedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const backgroundJobSchema = new Schema<BackgroundJobDoc>(
  {
    jobCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    type: {
      type: String,
      enum: [
        'export_orders',
        'export_finance',
        'export_inventory',
        'export_stock_movements',
        'snapshot_backup',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed'],
      default: 'queued',
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    processedRows: { type: Number, default: 0, min: 0 },
    totalRows: { type: Number, default: 0, min: 0 },
    filters: { type: Schema.Types.Mixed, default: {} },
    fileName: { type: String, default: '' },
    mimeType: { type: String, default: 'text/csv; charset=utf-8' },
    content: { type: String, default: '' },
    byteSize: { type: Number, default: 0, min: 0 },
    sha256: { type: String, default: '' },
    summary: { type: String, default: '' },
    error: { type: String, default: '' },
    trigger: { type: String, enum: ['manual', 'scheduled'], default: 'manual' },
    createdById: { type: String, default: '' },
    createdByName: { type: String, default: 'Hệ thống' },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true, collection: 'background_jobs' }
);

backgroundJobSchema.index({ createdAt: -1 });
backgroundJobSchema.index({ type: 1, status: 1, createdAt: -1 });
backgroundJobSchema.index({ trigger: 1, type: 1, completedAt: -1 });
backgroundJobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export function getBackgroundJobModel(conn: Connection): Model<BackgroundJobDoc> {
  return (
    (conn.models.BackgroundJob as Model<BackgroundJobDoc> | undefined) ??
    conn.model<BackgroundJobDoc>('BackgroundJob', backgroundJobSchema)
  );
}
