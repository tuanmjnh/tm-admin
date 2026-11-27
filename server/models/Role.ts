import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export interface RoleDoc {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  memberCount: number;
  permissions: Map<string, string[]>;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<RoleDoc>(
  {
    code: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    isSystem: { type: Boolean, default: false },
    memberCount: { type: Number, default: 0, min: 0 },
    permissions: { type: Map, of: [String], default: {} },
  },
  {
    timestamps: true,
    collection: 'roles',
  }
);

export function getRoleModel(conn: Connection): Model<RoleDoc> {
  return (
    (conn.models.Role as Model<RoleDoc>) ||
    conn.model<RoleDoc>('Role', roleSchema)
  );
}

function mapPermissionsToRecord(
  input: Map<string, string[]> | Record<string, string[]> | undefined
): Record<string, PermissionAction[]> {
  const out: Record<string, PermissionAction[]> = {};
  if (!input) return out;
  if (input instanceof Map) {
    for (const [k, v] of input.entries()) {
      out[k] = (v ?? []) as PermissionAction[];
    }
    return out;
  }
  for (const [k, v] of Object.entries(input)) {
    out[k] = (v ?? []) as PermissionAction[];
  }
  return out;
}

export function serializeRole(
  doc: RoleDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    description: doc.description ?? '',
    isSystem: Boolean(doc.isSystem),
    memberCount: doc.memberCount ?? 0,
    permissions: mapPermissionsToRecord(doc.permissions),
  };
}
