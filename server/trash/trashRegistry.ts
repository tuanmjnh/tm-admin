import 'server-only';
import { Types, type Connection, type Model } from 'mongoose';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getCategoryModel } from '@/server/models/Category';
import { getContentRedirectModel } from '@/server/models/ContentRedirect';
import { getCustomerModel } from '@/server/models/Customer';
import { getCustomerSegmentModel } from '@/server/models/CustomerSegment';
import { getPostModel } from '@/server/models/Post';
import { getProductModel } from '@/server/models/Product';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getQuotationModel } from '@/server/models/Quotation';
import { getRoleModel } from '@/server/models/Role';
import { getStaticPageModel } from '@/server/models/StaticPage';
import type { AuditModule } from '@/server/models/AuditLog';

export const TRASH_ENTITIES = [
  'product',
  'customer',
  'purchase_order',
  'quotation',
  'post',
  'page',
  'category',
  'customer_segment',
  'redirect',
  'role',
] as const;

export type TrashEntityType = (typeof TRASH_ENTITIES)[number];

export interface TrashItemDTO {
  id: string;
  entity: TrashEntityType;
  code: string;
  title: string;
  deletedAt: string | null;
  deletedBy: string;
}

interface TrashModel {
  countDocuments(filter: Record<string, unknown>): Promise<number>;
  find(filter: Record<string, unknown>): {
    sort(sort: Record<string, 1 | -1>): {
      limit(limit: number): {
        lean(): Promise<Array<Record<string, unknown>>>;
      };
    };
  };
  findOneAndUpdate(
    filter: Record<string, unknown>,
    update: Record<string, unknown>,
    options: Record<string, unknown>
  ): { lean(): Promise<Record<string, unknown> | null> };
  findOneAndDelete(filter: Record<string, unknown>): {
    lean(): Promise<Record<string, unknown> | null>;
  };
}

interface TrashAdapter {
  entity: TrashEntityType;
  auditModule: AuditModule;
  getModel: (conn: Connection) => TrashModel;
  formatRow: (doc: Record<string, unknown>) => TrashItemDTO;
  afterRestore?: () => void;
  afterPurge?: (conn: Connection, id: string) => Promise<void>;
}

function asTrashModel<T>(model: Model<T>): TrashModel {
  return model as unknown as TrashModel;
}

function isoDate(raw: unknown): string | null {
  if (!raw) return null;
  const parsed = new Date(raw as string | number | Date);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

const ADAPTERS: Record<TrashEntityType, TrashAdapter> = {
  product: {
    entity: 'product',
    auditModule: 'products',
    getModel: (c) => asTrashModel(getProductModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'product',
      code: String(doc.sku ?? ''),
      title: extractLocalizedString(doc.name, 'vi', String(doc.sku ?? doc._id)),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  customer: {
    entity: 'customer',
    auditModule: 'orders',
    getModel: (c) => asTrashModel(getCustomerModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'customer',
      code: String(doc.customerCode ?? ''),
      title: String(doc.name ?? doc.customerCode ?? doc._id),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  purchase_order: {
    entity: 'purchase_order',
    auditModule: 'products',
    getModel: (c) => asTrashModel(getPurchaseOrderModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'purchase_order',
      code: String(doc.poCode ?? ''),
      title: `${String(doc.poCode ?? doc._id)} · ${String(doc.supplierName ?? '')}`.trim(),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  quotation: {
    entity: 'quotation',
    auditModule: 'orders',
    getModel: (c) => asTrashModel(getQuotationModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'quotation',
      code: String(doc.code ?? doc.quoteCode ?? ''),
      title: `${String(doc.code ?? doc._id)} · ${String(doc.customerName ?? '')}`.trim(),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  post: {
    entity: 'post',
    auditModule: 'content',
    getModel: (c) => asTrashModel(getPostModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'post',
      code: String(doc.category ?? ''),
      title: extractLocalizedString(doc.title, 'vi', String(doc._id)),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  page: {
    entity: 'page',
    auditModule: 'content',
    getModel: (c) => asTrashModel(getStaticPageModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'page',
      code: String(doc.template ?? 'page'),
      title: extractLocalizedString(doc.title, 'vi', String(doc._id)),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  category: {
    entity: 'category',
    auditModule: 'content',
    getModel: (c) => asTrashModel(getCategoryModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'category',
      code: String(doc.type ?? ''),
      title: extractLocalizedString(doc.name, 'vi', String(doc._id)),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
    afterPurge: async (conn, id) => {
      await getCategoryModel(conn)
        .updateMany({ parentId: id }, { $set: { parentId: null } })
        .catch(() => {});
    },
  },
  customer_segment: {
    entity: 'customer_segment',
    auditModule: 'orders',
    getModel: (c) => asTrashModel(getCustomerSegmentModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'customer_segment',
      code: String(doc.code ?? ''),
      title: String(doc.title ?? doc.code ?? doc._id),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  redirect: {
    entity: 'redirect',
    auditModule: 'content',
    getModel: (c) => asTrashModel(getContentRedirectModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'redirect',
      code: String(doc.statusCode ?? 301),
      title: `${String(doc.fromPath ?? '')} → ${String(doc.toPath ?? '')}`,
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
  role: {
    entity: 'role',
    auditModule: 'settings',
    getModel: (c) => asTrashModel(getRoleModel(c)),
    formatRow: (doc) => ({
      id: String(doc._id),
      entity: 'role',
      code: String(doc.code ?? ''),
      title: String(doc.name ?? doc.code ?? doc._id),
      deletedAt: isoDate(doc.deletedAt ?? doc.updatedAt),
      deletedBy: String(doc.deletedBy ?? ''),
    }),
  },
};

export function getTrashAdapter(entity: TrashEntityType): TrashAdapter {
  return ADAPTERS[entity];
}

export async function listTrashItems(
  conn: Connection,
  entityFilter: TrashEntityType | 'all' = 'all',
  limit = 200
): Promise<{
  items: TrashItemDTO[];
  countsByEntity: Record<TrashEntityType, number>;
  total: number;
}> {
  const countsByEntity = Object.fromEntries(
    TRASH_ENTITIES.map((e) => [e, 0])
  ) as Record<TrashEntityType, number>;

  const targetEntities = entityFilter === 'all' ? TRASH_ENTITIES : [entityFilter];

  const countPromises = TRASH_ENTITIES.map(async (entity) => {
    const Model = ADAPTERS[entity].getModel(conn);
    const cnt = await Model.countDocuments({ isDeleted: true });
    countsByEntity[entity] = cnt;
  });

  const rows: TrashItemDTO[] = [];
  const perEntityLimit =
    entityFilter === 'all' ? Math.max(20, Math.ceil(limit / targetEntities.length)) : limit;

  const fetchPromises = targetEntities.map(async (entity) => {
    const adapter = ADAPTERS[entity];
    const Model = adapter.getModel(conn);
    const docs = await Model.find({ isDeleted: true })
      .sort({ deletedAt: -1, updatedAt: -1 })
      .limit(perEntityLimit)
      .lean();
    for (const doc of docs) {
      rows.push(adapter.formatRow(doc as unknown as Record<string, unknown>));
    }
  });

  await Promise.all([...countPromises, ...fetchPromises]);

  rows.sort((a, b) => {
    const ta = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
    const tb = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
    return tb - ta;
  });

  const total = Object.values(countsByEntity).reduce((s, n) => s + n, 0);
  return {
    items: rows.slice(0, limit),
    countsByEntity,
    total,
  };
}

export async function restoreTrashItem(
  conn: Connection,
  entity: TrashEntityType,
  id: string
): Promise<TrashItemDTO | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  const adapter = ADAPTERS[entity];
  const Model = adapter.getModel(conn);
  const restored = await Model.findOneAndUpdate(
    { _id: id, isDeleted: true },
    { $set: { isDeleted: false, deletedAt: null, deletedBy: '' } },
    { new: true }
  ).lean();
  if (!restored) return null;
  return adapter.formatRow(restored as unknown as Record<string, unknown>);
}

export async function purgeTrashItem(
  conn: Connection,
  entity: TrashEntityType,
  id: string
): Promise<TrashItemDTO | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  const adapter = ADAPTERS[entity];
  const Model = adapter.getModel(conn);
  const purged = await Model.findOneAndDelete({ _id: id, isDeleted: true }).lean();
  if (!purged) return null;
  if (adapter.afterPurge) {
    await adapter.afterPurge(conn, id);
  }
  return adapter.formatRow(purged as unknown as Record<string, unknown>);
}
