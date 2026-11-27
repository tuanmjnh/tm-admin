import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface CompanyDoc {
  key: string;
  companyName: Map<string, string>;
  brandName: string;
  taxCode: string;
  email: string;
  phone: string;
  address: string;
  about: Map<string, string>;
  updatedAt: Date;
}

const companySchema = new Schema<CompanyDoc>(
  {
    key: { type: String, required: true, unique: true, default: 'primary' },
    companyName: { type: Map, of: String, default: {} },
    brandName: { type: String, required: true, default: 'Sen Tuấn Commerce' },
    taxCode: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    about: { type: Map, of: String, default: {} },
  },
  {
    timestamps: true,
    collection: 'companies',
  }
);

export function getCompanyModel(conn: Connection): Model<CompanyDoc> {
  return (
    (conn.models.Company as Model<CompanyDoc>) || conn.model<CompanyDoc>('Company', companySchema)
  );
}
