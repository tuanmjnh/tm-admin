import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface SchemaMigrationDoc {
  name: string;
  checksum: string;
  domains: string[];
  appliedBy: string;
  appliedById: string;
  insertedCount: number;
  enrichedCount: number;
  summary: string;
  appliedAt: Date;
}

const schemaMigrationSchema = new Schema<SchemaMigrationDoc>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    checksum: { type: String, required: true, trim: true, maxlength: 128 },
    domains: { type: [String], default: [] },
    appliedBy: { type: String, default: 'System', trim: true, maxlength: 160 },
    appliedById: { type: String, default: '', trim: true, maxlength: 64 },
    insertedCount: { type: Number, default: 0, min: 0 },
    enrichedCount: { type: Number, default: 0, min: 0 },
    summary: { type: String, default: '', trim: true, maxlength: 500 },
    appliedAt: { type: Date, default: () => new Date(), index: true },
  },
  {
    timestamps: false,
    collection: 'schema_migrations',
  }
);

schemaMigrationSchema.index({ appliedAt: -1 });

export function getSchemaMigrationModel(conn: Connection): Model<SchemaMigrationDoc> {
  return (
    (conn.models.SchemaMigration as Model<SchemaMigrationDoc>) ||
    conn.model<SchemaMigrationDoc>('SchemaMigration', schemaMigrationSchema)
  );
}
