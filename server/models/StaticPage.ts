import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { buildSlugIndex, mapToRecord } from './Post';
import { sharedModel3DSchema, type ProductModel3DEntry } from './sharedSchemas';

export type StaticPageTemplate = 'standard' | 'landing' | 'policy' | 'contact';
export type StaticPageStatus = 'published' | 'draft';

export interface StaticPageDoc {
  title: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: { locale: string; value: string }[];
  body: Map<string, string>;
  seoTitle: Map<string, string>;
  seoDescription: Map<string, string>;
  seoKeywords?: string[];
  model3d?: ProductModel3DEntry | null;
  template: StaticPageTemplate;
  status: StaticPageStatus;
  editorPreference: 'tiptap' | 'tinymce';
  showInSitemap: boolean;
  author: string;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const staticPageSchema = new Schema<StaticPageDoc>(
  {
    title: { type: Map, of: String, default: {} },
    slug: { type: Map, of: String, default: {} },
    slugIndex: [
      {
        locale: { type: String, required: true },
        value: { type: String, required: true },
        _id: false,
      },
    ],
    body: { type: Map, of: String, default: {} },
    seoTitle: { type: Map, of: String, default: {} },
    seoDescription: { type: Map, of: String, default: {} },
    seoKeywords: { type: [String], default: [] },
    model3d: {
      type: sharedModel3DSchema,
      default: null,
    },
    template: {
      type: String,
      enum: ['standard', 'landing', 'policy', 'contact'],
      default: 'standard',
    },
    status: {
      type: String,
      enum: ['published', 'draft'],
      default: 'draft',
      index: true,
    },
    editorPreference: {
      type: String,
      enum: ['tiptap', 'tinymce'],
      default: 'tiptap',
    },
    showInSitemap: { type: Boolean, default: true },
    author: { type: String, default: 'Minh Tuấn', trim: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'static_pages',
  }
);

staticPageSchema.index({ 'slugIndex.locale': 1, 'slugIndex.value': 1 }, { unique: true, sparse: true });
staticPageSchema.index({ updatedAt: -1 });
staticPageSchema.index({ status: 1, updatedAt: -1 });

export function getStaticPageModel(conn: Connection): Model<StaticPageDoc> {
  return (
    (conn.models.StaticPage as Model<StaticPageDoc>) ||
    conn.model<StaticPageDoc>('StaticPage', staticPageSchema)
  );
}

function formatDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function serializeStaticPage(
  doc: StaticPageDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    title: mapToRecord(doc.title),
    slug: mapToRecord(doc.slug),
    body: mapToRecord(doc.body),
    seoTitle: mapToRecord(doc.seoTitle),
    seoDescription: mapToRecord(doc.seoDescription),
    seoKeywords: Array.isArray(doc.seoKeywords) ? doc.seoKeywords : [],
    model3d: doc.model3d ?? null,
    template: doc.template ?? 'standard',
    status: doc.status ?? 'draft',
    editorPreference: doc.editorPreference ?? 'tiptap',
    showInSitemap: doc.showInSitemap !== false,
    author: doc.author || 'Minh Tuấn',
    updatedAt: doc.updatedAt ? formatDate(new Date(doc.updatedAt)) : '25/11/2026',
  };
}

export { buildSlugIndex };
