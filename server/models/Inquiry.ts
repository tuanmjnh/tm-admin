import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type InquiryType = 'contact' | 'wholesale' | 'warranty' | 'support';
export type InquiryPriority = 'normal' | 'high' | 'urgent';
export type InquiryStatus = 'new' | 'in_progress' | 'resolved' | 'archived';
export type InquirySource = 'website' | 'portal' | 'hotline';

export interface InquiryDoc {
  ticketCode: string;
  type: InquiryType;
  customerName: string;
  phone: string;
  email: string;
  company: string;
  subject: string;
  message: string;
  priority: InquiryPriority;
  status: InquiryStatus;
  assignee: string;
  internalNote: string;
  source: InquirySource;
  createdAt: Date;
  updatedAt: Date;
}

const inquirySchema = new Schema<InquiryDoc>(
  {
    ticketCode: { type: String, required: true, trim: true, unique: true },
    type: {
      type: String,
      enum: ['contact', 'wholesale', 'warranty', 'support'],
      default: 'contact',
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    company: { type: String, default: '', trim: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ['normal', 'high', 'urgent'],
      default: 'normal',
    },
    status: {
      type: String,
      enum: ['new', 'in_progress', 'resolved', 'archived'],
      default: 'new',
      index: true,
    },
    assignee: { type: String, default: '', trim: true },
    internalNote: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['website', 'portal', 'hotline'],
      default: 'website',
    },
  },
  {
    timestamps: true,
    collection: 'inquiries',
  }
);

inquirySchema.index({ createdAt: -1 });

export function getInquiryModel(conn: Connection): Model<InquiryDoc> {
  return (
    (conn.models.Inquiry as Model<InquiryDoc>) ||
    conn.model<InquiryDoc>('Inquiry', inquirySchema)
  );
}

function formatDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function serializeInquiry(
  doc: InquiryDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    ticketCode: doc.ticketCode,
    type: doc.type ?? 'contact',
    customerName: doc.customerName,
    phone: doc.phone ?? '',
    email: doc.email ?? '',
    company: doc.company ?? '',
    subject: doc.subject,
    message: doc.message,
    priority: doc.priority ?? 'normal',
    status: doc.status ?? 'new',
    assignee: doc.assignee ?? '',
    internalNote: doc.internalNote ?? '',
    source: doc.source ?? 'website',
    createdAt: doc.createdAt ? formatDateTime(new Date(doc.createdAt)) : '25/11/2026',
  };
}
