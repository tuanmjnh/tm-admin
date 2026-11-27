import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface SlugIndexEntry {
  locale: string;
  value: string;
}

export interface PostDoc {
  title: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: SlugIndexEntry[];
  body: Map<string, string>;
  category: string;
  status: 'published' | 'draft' | 'scheduled';
  editorPreference: 'tiptap' | 'tinymce';
  views: number;
  author: string;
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
    body: { type: Map, of: String, default: {} },
    category: { type: String, required: true, default: 'Tin tức', index: true },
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
  },
  {
    timestamps: true,
    collection: 'posts',
  }
);

// Fast lookup & uniqueness per locale without hardcoding locale keys
postSchema.index({ 'slugIndex.locale': 1, 'slugIndex.value': 1 }, { unique: true, sparse: true });
postSchema.index({ status: 1, updatedAt: -1 });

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

export function mapToRecord(input: Map<string, string> | Record<string, string> | undefined): Record<string, string> {
  if (!input) return {};
  if (input instanceof Map) {
    return Object.fromEntries(input.entries());
  }
  return { ...input };
}

export function getPostModel(conn: Connection): Model<PostDoc> {
  return (conn.models.Post as Model<PostDoc>) || conn.model<PostDoc>('Post', postSchema);
}
