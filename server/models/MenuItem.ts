import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type {
  MenuLinkType as SharedMenuLinkType,
  MenuLocation as SharedMenuLocation,
} from '@tuanmjnh/tm-data-contracts/navigation';
import { mapToRecord } from './Post';

export type MenuLocation = SharedMenuLocation;
export type MenuLinkType = SharedMenuLinkType;

export function normalizeMenuLocation(raw: unknown): MenuLocation {
  if (raw === 'footer' || raw === 'quick' || raw === 'header') {
    return raw;
  }
  return 'header';
}

export interface MenuItemDoc {
  menuId?: string | null;
  menu?: string | null;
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
    menuId: { type: String, default: null, index: true },
    menu: { type: String, default: null, index: true },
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
  doc: MenuItemDoc & { _id: { toString: () => string } },
  menuPositionById?: Map<string, string>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const labelRec = mapToRecord(doc.label);
  const label =
    Object.keys(labelRec).length > 0 ? labelRec : mapToRecord(raw.title as Map<string, string>);
  const hrefRec = mapToRecord(doc.href);
  const href =
    Object.keys(hrefRec).length > 0 ? hrefRec : mapToRecord(raw.url as Map<string, string>);
  const menuId = raw.menuId ? String(raw.menuId) : raw.menu ? String(raw.menu) : null;
  const posFromGroup = menuId && menuPositionById ? menuPositionById.get(menuId) : undefined;
  // When an item belongs to a MenuGroup, the group's position is the source of truth
  // so Mongoose's default `location: 'header'` never silently overrides footer/quick groups.
  const rawLoc = posFromGroup ?? raw.location;
  const location: MenuLocation = normalizeMenuLocation(rawLoc);
  const linkType: MenuLinkType =
    raw.linkType === 'category' || raw.linkType === 'external' || raw.linkType === 'internal'
      ? raw.linkType
      : raw.type === 'category'
        ? 'category'
        : raw.target === '_blank'
          ? 'external'
          : 'internal';

  return {
    id: doc._id.toString(),
    menuId,
    location,
    label,
    href,
    linkType,
    parentId: raw.parentId ? String(raw.parentId) : raw.pid ? String(raw.pid) : null,
    sortOrder: Number(raw.sortOrder ?? raw.sort ?? 0) || 0,
    openInNewTab: Boolean(raw.openInNewTab ?? raw.target === '_blank'),
    active:
      typeof raw.active === 'boolean'
        ? raw.active
        : typeof raw.isVisible === 'boolean'
          ? raw.isVisible
          : true,
  };
}
