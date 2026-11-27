import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { mapToRecord } from './Post';

export type MenuLocation = 'header' | 'footer' | 'quick';
export type MenuLinkType = 'internal' | 'category' | 'external';

export interface MenuItemDoc {
  location: MenuLocation;
  label: Map<string, string>;
  href: Map<string, string>;
  linkType: MenuLinkType;
  parentId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const menuItemSchema = new Schema<MenuItemDoc>(
  {
    location: {
      type: String,
      enum: ['header', 'footer', 'quick'],
      default: 'header',
      index: true,
    },
    label: { type: Map, of: String, default: {} },
    href: { type: Map, of: String, default: {} },
    linkType: {
      type: String,
      enum: ['internal', 'category', 'external'],
      default: 'internal',
    },
    parentId: { type: String, default: null },
    sortOrder: { type: Number, default: 0, min: 0 },
    openInNewTab: { type: Boolean, default: false },
    active: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    collection: 'menu_items',
  }
);

menuItemSchema.index({ location: 1, sortOrder: 1 });

export function getMenuItemModel(conn: Connection): Model<MenuItemDoc> {
  return (
    (conn.models.MenuItem as Model<MenuItemDoc>) ||
    conn.model<MenuItemDoc>('MenuItem', menuItemSchema)
  );
}

export function serializeMenuItem(
  doc: MenuItemDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    location: doc.location,
    label: mapToRecord(doc.label),
    href: mapToRecord(doc.href),
    linkType: doc.linkType ?? 'internal',
    parentId: doc.parentId ?? null,
    sortOrder: doc.sortOrder ?? 0,
    openInNewTab: Boolean(doc.openInNewTab),
    active: doc.active !== false,
  };
}
