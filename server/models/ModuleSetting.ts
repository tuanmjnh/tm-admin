import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface ModuleSettingDoc {
  tenantCode: string;
  moduleKey: string;
  enabled: boolean;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const moduleSettingSchema = new Schema<ModuleSettingDoc>(
  {
    tenantCode: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      default: 'default',
      maxlength: 48,
    },
    moduleKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 48,
    },
    enabled: {
      type: Boolean,
      required: true,
      default: true,
    },
    updatedBy: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
  },
  {
    timestamps: true,
    collection: 'module_settings',
  }
);

moduleSettingSchema.index({ tenantCode: 1, moduleKey: 1 }, { unique: true });
moduleSettingSchema.index({ tenantCode: 1, enabled: 1 });

export function getModuleSettingModel(conn: Connection): Model<ModuleSettingDoc> {
  return (
    (conn.models.ModuleSetting as Model<ModuleSettingDoc>) ||
    conn.model<ModuleSettingDoc>('ModuleSetting', moduleSettingSchema)
  );
}
