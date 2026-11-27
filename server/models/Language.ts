import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface LanguageDoc {
  code: string;
  name: string;
  nativeName: string;
  enabled: boolean;
  isDefault: boolean;
  updatedAt: Date;
}

const languageSchema = new Schema<LanguageDoc>(
  {
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    nativeName: { type: String, required: true, trim: true },
    enabled: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    collection: 'languages',
  }
);

export function getLanguageModel(conn: Connection): Model<LanguageDoc> {
  return (
    (conn.models.Language as Model<LanguageDoc>) ||
    conn.model<LanguageDoc>('Language', languageSchema)
  );
}
