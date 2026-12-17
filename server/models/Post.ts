import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { sharedModel3DSchema, type ProductModel3DEntry } from './sharedSchemas';

export interface SlugIndexEntry {
  locale: string;
  value: string;
}

export type PostFormat =
  | 'standard'
  | 'gallery'
  | 'video'
  | 'audio'
  | 'quote'
  | 'link'
  | 'dynamic'
  | '3d';

export interface PostMediaItem {
  type: 'video' | 'audio' | 'iframe';
  url: string;
  title?: string;
}

export interface PostQuoteData {
  text: Map<string, string>;
  author: string;
}

export interface PostDoc {
  title: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: SlugIndexEntry[];
  excerpt: Map<string, string>;
  body: Map<string, string>;
  category: string;
  format: PostFormat;
  thumbnail: string;
  gallery: string[];
  media: PostMediaItem[];
  model3d?: ProductModel3DEntry | null;
  quote?: PostQuoteData | null;
  linkUrl: string;
  tags: string[];
  seoTitle?: Map<string, string>;
  seoDescription?: Map<string, string>;
  seoKeywords?: string[];
  status: 'published' | 'draft' | 'scheduled';
  editorPreference: 'tiptap' | 'tinymce';
  views: number;
  author: string;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const slugIndexSchema = new Schema<SlugIndexEntry>(
  {
    locale: { type: String, required: true },
    value: { type: String, required: true },
  },
  { _id: false }
);

const postSchema = new Schema<PostDoc>(
  {
    title: { type: Map, of: String, default: {} },
    slug: { type: Map, of: String, default: {} },
    slugIndex: { type: [slugIndexSchema], default: [] },
    excerpt: { type: Map, of: String, default: {} },
    body: { type: Map, of: String, default: {} },
    category: { type: String, required: true, default: 'Tin tức', index: true },
    format: {
      type: String,
      enum: ['standard', 'gallery', 'video', 'audio', 'quote', 'link', 'dynamic', '3d'],
      default: 'standard',
      index: true,
    },
    thumbnail: { type: String, default: '' },
    gallery: { type: [String], default: [] },
    media: {
      type: [
        new Schema(
          {
            type: { type: String, enum: ['video', 'audio', 'iframe'], required: true },
            url: { type: String, required: true },
            title: { type: String, default: '' },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    model3d: {
      type: sharedModel3DSchema,
      default: null,
    },
    quote: {
      type: new Schema(
        {
          text: { type: Map, of: String, default: {} },
          author: { type: String, default: '' },
        },
        { _id: false }
      ),
      default: null,
    },
    linkUrl: { type: String, default: '' },
    tags: { type: [String], default: [] },
    seoTitle: { type: Map, of: String, default: {} },
    seoDescription: { type: Map, of: String, default: {} },
    seoKeywords: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['published', 'draft', 'scheduled'],
      default: 'draft',
      index: true,
    },
    editorPreference: {
      type: String,
      enum: ['tiptap', 'tinymce'],
      default: 'tiptap',
    },
    views: { type: Number, default: 0 },
    author: { type: String, default: 'Minh Tuấn' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'posts',
  }
);

// Fast lookup & uniqueness per locale without hardcoding locale keys
postSchema.index({ 'slugIndex.locale': 1, 'slugIndex.value': 1 }, { unique: true, sparse: true });
postSchema.index({ updatedAt: -1 });
postSchema.index({ status: 1, updatedAt: -1 });
postSchema.index({ category: 1, status: 1, updatedAt: -1 });

export function buildSlugIndex(slugMap: Record<string, string>): SlugIndexEntry[] {
  const entries: SlugIndexEntry[] = [];
  for (const [locale, raw] of Object.entries(slugMap)) {
    const value = raw?.trim().toLowerCase();
    if (locale && value) {
      entries.push({ locale, value });
    }
  }
  return entries;
}

export function mapToRecord(
  input: Map<string, string> | Record<string, string> | string | undefined | null
): Record<string, string> {
  if (!input) return {};
  if (typeof input === 'string') {
    const trimmed = input.trim();
    return trimmed ? { vi: trimmed } : {};
  }
  if (input instanceof Map) {
    return Object.fromEntries(
      Array.from(input.entries()).map(([k, v]) => [String(k), typeof v === 'string' ? v : String(v ?? '')])
    );
  }
  if (typeof input !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined && v !== null) {
      out[k] = typeof v === 'string' ? v : String(v);
    }
  }
  return out;
}

export function getPostModel(conn: Connection): Model<PostDoc> {
  return (conn.models.Post as Model<PostDoc>) || conn.model<PostDoc>('Post', postSchema);
}
