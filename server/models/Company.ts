import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface CompanyAddressSubdoc {
  id: string;
  label: Map<string, string> | Record<string, string>;
  address: Map<string, string> | Record<string, string>;
  fullAddress: Map<string, string> | Record<string, string>;
  phone: string;
  email: string;
  mapEmbed: string | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface CompanyDoc {
  key: string;
  companyName: Map<string, string>;
  brandName: string;
  taxCode: string;
  email: string;
  phone: string;
  /** Legacy primary address string retained for backward compatibility */
  address: string;
  /** Canonical multi-location addresses aligned with @tuanmjnh/tm-data-contracts/config */
  addresses: CompanyAddressSubdoc[];
  about: Map<string, string>;
  updatedAt: Date;
}

const companyAddressSubSchema = new Schema<CompanyAddressSubdoc>(
  {
    id: { type: String, required: true, trim: true },
    label: { type: Map, of: String, default: {} },
    address: { type: Map, of: String, default: {} },
    fullAddress: { type: Map, of: String, default: {} },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    mapEmbed: { type: String, default: null, trim: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const companySchema = new Schema<CompanyDoc>(
  {
    key: { type: String, required: true, unique: true, default: 'primary' },
    companyName: { type: Map, of: String, default: {} },
    brandName: { type: String, required: true, default: 'Sen Tuấn Commerce' },
    taxCode: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    addresses: { type: [companyAddressSubSchema], default: [] },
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
