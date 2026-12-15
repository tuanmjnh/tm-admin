import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { MenuLinkType, MenuLocation } from './MenuItem';

export interface MenuRevisionItemSnapshot {
  legacyId: string;
  menuId: string | null;
  location: MenuLocation;
  label: Record<string, string>;
  href: Record<string, string>;
  linkType: MenuLinkType;
  parentLegacyId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
}

export interface MenuRevisionDoc {
  menuId: string | null;
  location: MenuLocation;
  label: string;
  itemCount: number;
  items: MenuRevisionItemSnapshot[];
  createdBy: string;
  createdAt: Date;
}

const menuRevisionItemSchema = new Schema<MenuRevisionItemSnapshot>(
  {
    legacyId: { type: String, required: true },
    menuId: { type: String, default: null },
    location: { type: String, enum: ['header', 'footer', 'quick'], default: 'header' },
    label: { type: Schema.Types.Mixed, default: {} },
    href: { type: Schema.Types.Mixed, default: {} },
    linkType: { type: String, enum: ['internal', 'category', 'external'], default: 'internal' },
    parentLegacyId: { type: String, default: null },
    sortOrder: { type: Number, default: 0 },
    openInNewTab: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
  },
  { _id: false }
);

const menuRevisionSchema = new Schema<MenuRevisionDoc>(
  {
    menuId: { type: String, default: null, index: true },
    location: {
      type: String,
      enum: ['header', 'footer', 'quick'],
      default: 'header',
      index: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 140 },
    itemCount: { type: Number, default: 0, min: 0 },
    items: { type: [menuRevisionItemSchema], default: [] },
    createdBy: { type: String, default: '' },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'menu_revisions',
  }
);

menuRevisionSchema.index({ menuId: 1, location: 1, createdAt: -1 });

export function getMenuRevisionModel(conn: Connection): Model<MenuRevisionDoc> {
  return (
    (conn.models.MenuRevision as Model<MenuRevisionDoc>) ||
    conn.model<MenuRevisionDoc>('MenuRevision', menuRevisionSchema)
  );
}

export function serializeMenuRevision(
  doc: MenuRevisionDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    menuId: doc.menuId ?? null,
    location: doc.location,
    label: doc.label,
    itemCount: Number(doc.itemCount ?? (Array.isArray(doc.items) ? doc.items.length : 0)),
    createdBy: doc.createdBy ?? '',
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}
