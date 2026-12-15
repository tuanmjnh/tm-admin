import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type InquiryType = 'contact' | 'wholesale' | 'warranty' | 'support';
export type InquiryPriority = 'normal' | 'high' | 'urgent';
export type InquiryStatus = 'new' | 'in_progress' | 'resolved' | 'archived';
export type InquirySource = 'website' | 'portal' | 'hotline';

export interface InquiryReplySubdoc {
  id: string;
  subject: string;
  body: string;
  sentBy: string;
  sentAt: Date;
  channel: 'email' | 'note';
  deliveryStatus?: 'sent' | 'logged' | 'failed';
}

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
  replies?: InquiryReplySubdoc[];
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
    replies: {
      type: [
        new Schema<InquiryReplySubdoc>(
          {
            id: { type: String, required: true },
            subject: { type: String, default: '', trim: true },
            body: { type: String, required: true, trim: true },
            sentBy: { type: String, default: '', trim: true },
            sentAt: { type: Date, default: () => new Date() },
            channel: { type: String, enum: ['email', 'note'], default: 'email' },
            deliveryStatus: {
              type: String,
              enum: ['sent', 'logged', 'failed'],
              default: 'logged',
            },
          },
          { _id: false }
        ),
      ],
      default: [],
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
    replies: Array.isArray(doc.replies)
      ? doc.replies.map((r) => ({
          id: r.id,
          subject: r.subject ?? '',
          body: r.body,
          sentBy: r.sentBy ?? '',
          sentAt: r.sentAt ? new Date(r.sentAt).toISOString() : new Date().toISOString(),
          channel: r.channel === 'note' ? ('note' as const) : ('email' as const),
          deliveryStatus: r.deliveryStatus ?? 'logged',
        }))
      : [],
    createdAt: doc.createdAt ? formatDateTime(new Date(doc.createdAt)) : '25/11/2026',
  };
}
