import 'server-only';
import type { Connection, Types } from 'mongoose';
import {
  DEFAULT_SELECTED_MODULE_IDS,
  PROTECTED_CORE_COLLECTIONS,
  SEED_MODULES,
  SEED_TAG,
  getSeedScaleDefinition,
  resolveSeedModuleOrder,
  type GeneratedDemoAccountInfo,
  type SeedCollectionDelta,
  type SeedExecutionMode,
  type SeedInventoryItem,
  type SeedModuleId,
  type SeedModuleRunResult,
  type SeedPurgeReport,
  type SeedReseedReport,
  type SeedRunOptions,
  type SeedRunReport,
} from '@/lib/seedCatalog';
import { SHIPPING_CARRIER_PRESETS } from '@/lib/shippingCarriers';
import {
  INDUSTRY_PACKS,
  VIETNAMESE_CUSTOMERS_POOL,
  createSeededRng,
  pickOne,
  randInt,
} from './industryData';
import {
  buildRichProductMeta,
  pickDemoAvatar,
  pickDemoImageForKeyword,
  pickDemoImagesForKeyword,
  resolveDemoImageByKey,
  resolveDemoImagesByKeys,
  seedCatalogTaxonomy,
  seedDeliveryDispatch,
  seedMediaAndSeo,
  seedOptInDemoAccounts,
  seedShowcasePagesAndMenus,
  seedWarehouseStocks,
} from './extendedSeeders';
import {
  CURATED_DEMO_IMAGES,
  SHOWCASE_EXTENDED_CUSTOMERS,
  SHOWCASE_STAFF_POOL,
} from './showcaseData';

/**
 * Hard security boundary: these collections are NEVER deleted by purge_seeded,
 * regardless of input parameters or document tags.
 */
const NEVER_PURGE_COLLECTIONS = new Set<string>(PROTECTED_CORE_COLLECTIONS);

type RawDb = NonNullable<Connection['db']>;

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function ymd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildSlugIndex(slugMap: Record<string, string>) {
  return Object.entries(slugMap)
    .filter(([locale, value]) => Boolean(locale) && Boolean(value))
    .map(([locale, value]) => ({ locale, value: String(value).trim().toLowerCase() }));
}

function normalizeForLegacyMatch(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const LEGACY_COMPANY_UNSET_FIELDS: Record<string, ''> = {
  name: '',
  shortName: '',
  desc: '',
  description: '',
  slogan: '',
  fax: '',
  isDeleted: '',
  deletedAt: '',
};

function collectStringsRecursive(value: unknown, out: string[], depth = 0): void {
  if (depth > 3 || value === null || value === undefined) return;
  if (typeof value === 'string') {
    if (value.trim()) out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStringsRecursive(item, out, depth + 1);
    return;
  }
  if (value instanceof Map) {
    for (const v of value.values()) collectStringsRecursive(v, out, depth + 1);
    return;
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k === '_id') continue;
      collectStringsRecursive(v, out, depth + 1);
    }
  }
}

function isLegacySenTuanCompany(doc: Record<string, unknown> | null | undefined): boolean {
  if (!doc) return false;
  const legacyPattern = /sen[\s_-]*tuan|sentuan|noithatsentuan/;
  const candidates: string[] = [];
  const fields = [
    doc.brandName,
    doc.legalName,
    doc.email,
    doc.website,
    doc.phone,
    doc.hotline,
    doc.fax,
    doc.address,
    doc.addresses,
    doc.logoUrl,
    doc.logo,
    doc.favicon,
    doc.coverImage,
    doc.companyName,
    doc.name,
    doc.shortName,
    doc.about,
    doc.desc,
    doc.description,
    doc.slogan,
    doc.workingHours,
    doc.businessLicense,
    doc.bankInfo,
    doc.socialLinks,
    doc.seoDefaults,
  ];
  for (const field of fields) {
    collectStringsRecursive(field, candidates);
  }
  return candidates.some((val) => legacyPattern.test(normalizeForLegacyMatch(val)));
}

function createDelta(collection: string): SeedCollectionDelta {
  return {
    collection,
    inserted: 0,
    updated: 0,
    skipped: 0,
    totalProcessed: 0,
  };
}

interface QueuedSeedItem {
  filter: Record<string, unknown>;
  filterKeys: string[];
  keysSignature: string;
  stampedDoc: Record<string, unknown>;
  delta: SeedCollectionDelta;
  protectedCore: boolean;
}

const READ_BATCH_CHUNK = 150;
const WRITE_BATCH_CHUNK = 200;

function getByDotPath(obj: Record<string, unknown>, dotPath: string): unknown {
  if (Object.prototype.hasOwnProperty.call(obj, dotPath)) {
    return obj[dotPath];
  }
  const parts = dotPath.split('.');
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function buildFilterKey(doc: Record<string, unknown>, keys: string[]): string {
  return JSON.stringify(keys.map((k) => getByDotPath(doc, k) ?? null));
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  if (arr.length <= size) return [arr];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function createSeedBatcher(db: RawDb, mode: SeedExecutionMode) {
  const queues = new Map<string, QueuedSeedItem[]>();

  const enqueue = async (
    _db: RawDb,
    collectionName: string,
    filter: Record<string, unknown>,
    doc: Record<string, unknown>,
    _mode: SeedExecutionMode,
    delta: SeedCollectionDelta,
    opts: {
      moduleId: SeedModuleId;
      industry: string;
      protectedCore?: boolean;
    }
  ): Promise<void> => {
    const stampedDoc: Record<string, unknown> = opts.protectedCore
      ? { ...doc }
      : {
          ...doc,
          _seedTag: SEED_TAG,
          _seedModule: opts.moduleId,
          _seedIndustry: opts.industry,
        };
    const filterKeys = Object.keys(filter).sort();
    const keysSignature = filterKeys.join('|');
    const list = queues.get(collectionName) ?? [];
    list.push({
      filter,
      filterKeys,
      keysSignature,
      stampedDoc,
      delta,
      protectedCore: Boolean(opts.protectedCore),
    });
    queues.set(collectionName, list);
  };

  const flushCollection = async (collectionName: string): Promise<void> => {
    const items = queues.get(collectionName);
    if (!items || items.length === 0) return;
    queues.delete(collectionName);

    const col = db.collection(collectionName);
    const now = new Date();

    // Group by filter key shape (usually 1 shape per collection) so $or queries stay minimal and exact.
    const byShape = new Map<string, QueuedSeedItem[]>();
    for (const item of items) {
      const group = byShape.get(item.keysSignature) ?? [];
      group.push(item);
      byShape.set(item.keysSignature, group);
    }

    const toInsert: Array<{ doc: Record<string, unknown>; delta: SeedCollectionDelta }> = [];
    const toUpdate: Array<{
      _id: Types.ObjectId;
      set: Record<string, unknown>;
      delta: SeedCollectionDelta;
    }> = [];

    await Promise.all(
      Array.from(byShape.values()).map(async (groupItems) => {
        const filterKeys = groupItems[0].filterKeys;
        const projection: Record<string, 1> = { _id: 1, _seedTag: 1 };
        for (const k of filterKeys) projection[k] = 1;

        const uniqueFilters: Record<string, unknown>[] = [];
        const seenFilterKeys = new Set<string>();
        for (const item of groupItems) {
          const fk = buildFilterKey(item.filter, filterKeys);
          if (!seenFilterKeys.has(fk)) {
            seenFilterKeys.add(fk);
            uniqueFilters.push(item.filter);
          }
        }

        const existingMap = new Map<string, Record<string, unknown>>();
        if (uniqueFilters.length > 0) {
          const chunks = chunkArray(uniqueFilters, READ_BATCH_CHUNK);
          const fetchedChunks = await Promise.all(
            chunks.map((chunk) =>
              col
                .find(chunk.length === 1 ? chunk[0] : { $or: chunk })
                .project(projection)
                .toArray()
            )
          );
          for (const docs of fetchedChunks) {
            for (const doc of docs) {
              const fk = buildFilterKey(doc, filterKeys);
              if (!existingMap.has(fk)) {
                existingMap.set(fk, doc);
              }
            }
          }
        }

        const queuedInsertKeys = new Set<string>();
        for (const item of groupItems) {
          item.delta.totalProcessed += 1;
          const fk = buildFilterKey(item.filter, filterKeys);
          const existing = existingMap.get(fk);

          if (mode === 'dry_run') {
            if (!existing && !queuedInsertKeys.has(fk)) {
              queuedInsertKeys.add(fk);
              item.delta.inserted += 1;
            } else {
              item.delta.skipped += 1;
            }
            continue;
          }

          if (!existing) {
            if (queuedInsertKeys.has(fk)) {
              item.delta.skipped += 1;
              continue;
            }
            queuedInsertKeys.add(fk);
            toInsert.push({
              doc: {
                ...item.stampedDoc,
                createdAt: item.stampedDoc.createdAt ?? now,
                updatedAt: item.stampedDoc.updatedAt ?? now,
              },
              delta: item.delta,
            });
            continue;
          }

          if (mode === 'refresh_seeded' && !item.protectedCore && existing._seedTag === SEED_TAG) {
            const { createdAt: _ignoreCreatedAt, ...updatable } = item.stampedDoc;
            void _ignoreCreatedAt;
            toUpdate.push({
              _id: existing._id as Types.ObjectId,
              set: { ...updatable, updatedAt: now },
              delta: item.delta,
            });
            continue;
          }

          item.delta.skipped += 1;
        }
      })
    );

    if (mode === 'dry_run') return;

    // Execute writes in parallel chunks via insertMany / bulkWrite (falling back to insertOne/updateOne on minimal stubs).
    const writeTasks: Array<Promise<void>> = [];

    if (toInsert.length > 0) {
      for (const chunk of chunkArray(toInsert, WRITE_BATCH_CHUNK)) {
        writeTasks.push(
          (async () => {
            const docs = chunk.map((c) => c.doc);
            if (typeof col.insertMany === 'function') {
              try {
                const res = await col.insertMany(docs, { ordered: false });
                const insertedCount =
                  typeof res.insertedCount === 'number' ? res.insertedCount : chunk.length;
                if (insertedCount === chunk.length) {
                  for (const c of chunk) c.delta.inserted += 1;
                } else {
                  let remaining = insertedCount;
                  for (const c of chunk) {
                    if (remaining > 0) {
                      c.delta.inserted += 1;
                      remaining -= 1;
                    } else {
                      c.delta.skipped += 1;
                    }
                  }
                }
              } catch (err) {
                const bulkErr = err as {
                  code?: number;
                  insertedCount?: number;
                  result?: { insertedCount?: number };
                  writeErrors?: Array<{ index?: number; code?: number }>;
                };
                const errIndexes = new Set(
                  (bulkErr.writeErrors ?? [])
                    .filter((we) => we.code === 11000 && typeof we.index === 'number')
                    .map((we) => we.index as number)
                );
                if (errIndexes.size > 0 || bulkErr.code === 11000) {
                  chunk.forEach((c, idx) => {
                    if (errIndexes.has(idx)) {
                      c.delta.skipped += 1;
                    } else {
                      c.delta.inserted += 1;
                    }
                  });
                } else {
                  throw err;
                }
              }
            } else {
              await Promise.all(docs.map((doc) => col.insertOne(doc)));
              for (const c of chunk) c.delta.inserted += 1;
            }
          })()
        );
      }
    }

    if (toUpdate.length > 0) {
      for (const chunk of chunkArray(toUpdate, WRITE_BATCH_CHUNK)) {
        writeTasks.push(
          (async () => {
            if (typeof col.bulkWrite === 'function') {
              await col.bulkWrite(
                chunk.map((u) => ({
                  updateOne: {
                    filter: { _id: u._id, _seedTag: SEED_TAG },
                    update: { $set: u.set },
                  },
                })),
                { ordered: false }
              );
            } else {
              await Promise.all(
                chunk.map((u) =>
                  col.updateOne({ _id: u._id, _seedTag: SEED_TAG }, { $set: u.set })
                )
              );
            }
            for (const u of chunk) u.delta.updated += 1;
          })()
        );
      }
    }

    await Promise.all(writeTasks);
  };

  const flush = async (...collectionNames: string[]): Promise<void> => {
    const names =
      collectionNames.length > 0 ? collectionNames : Array.from(queues.keys());
    await Promise.all(names.map((name) => flushCollection(name)));
  };

  return { apply: enqueue, flush };
}

export async function getSeedInventory(conn: Connection): Promise<SeedInventoryItem[]> {
  const db = conn.db;
  if (!db) return [];

  const items = await Promise.all(
    SEED_MODULES.map(async (mod) => {
      const collections = await Promise.all(
        mod.collections.map(async (name) => {
          const col = db.collection(name);
          const [totalCount, seededCount] = await Promise.all([
            col.countDocuments({}),
            mod.protectedFromPurge
              ? Promise.resolve(0)
              : col.countDocuments({ _seedTag: SEED_TAG }),
          ]);
          return { name, totalCount, seededCount };
        })
      );

      return {
        moduleId: mod.id,
        collections,
        totalCount: collections.reduce((s, c) => s + c.totalCount, 0),
        seededCount: collections.reduce((s, c) => s + c.seededCount, 0),
      };
    })
  );

  return items;
}

export async function runCustomSeed(
  conn: Connection,
  rawOptions: SeedRunOptions,
  actorName: string
): Promise<SeedRunReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const startedAt = Date.now();
  const mode: SeedExecutionMode = rawOptions.mode;
  const dryRun = mode === 'dry_run';
  const industry = rawOptions.industry;
  const scale = rawOptions.scale;
  const dateRangeDays = Math.min(90, Math.max(1, Math.floor(rawOptions.dateRangeDays || 14)));
  const seedNumber = Math.min(999_999, Math.max(1, Math.floor(rawOptions.seedNumber || 2026)));
  const selectedModules: SeedModuleId[] =
    rawOptions.modules.length > 0 ? rawOptions.modules : [...DEFAULT_SELECTED_MODULE_IDS];
  const resolvedModules = resolveSeedModuleOrder(
    selectedModules,
    rawOptions.autoResolveDependencies
  );

  const pack = INDUSTRY_PACKS[industry] ?? INDUSTRY_PACKS.office_tech;
  const scaleDef = getSeedScaleDefinition(scale);
  const brandName = rawOptions.brandName?.trim() || pack.brandName;
  const rng = createSeededRng(seedNumber);
  const now = new Date();
  const year = now.getFullYear();

  const results: SeedModuleRunResult[] = [];
  const generatedDemoAccounts: GeneratedDemoAccountInfo[] = [];
  const batcher = createSeedBatcher(db, mode);
  const applySeedRecord = batcher.apply;

  for (const moduleId of resolvedModules) {
    const modStart = Date.now();
    const deltas: SeedCollectionDelta[] = [];

    if (moduleId === 'core_system') {
      const companiesCol = db.collection('companies');
      const [existingCompany, configCount] = await Promise.all([
        (async () => {
          const primary = await companiesCol.findOne({ key: 'primary' });
          if (primary) return primary;
          const activeDoc = await companiesCol.findOne(
            { isDeleted: { $ne: true } },
            { sort: { updatedAt: -1 } }
          );
          if (activeDoc) return activeDoc;
          return companiesCol.findOne({});
        })(),
        db.collection('system_configs').countDocuments({}),
      ]);

      const langDelta = createDelta('languages');
      for (const lang of [
        { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', isDefault: true, enabled: true },
        { code: 'en', name: 'English', nativeName: 'English', isDefault: false, enabled: true },
      ]) {
        await applySeedRecord(db, 'languages', { code: lang.code }, lang, mode, langDelta, {
          moduleId,
          industry,
          protectedCore: true,
        });
      }
      deltas.push(langDelta);

      const demoCompanyPayload = {
        key: 'primary',
        companyName: { vi: pack.legalName, en: brandName },
        brandName,
        legalName: pack.legalName,
        taxCode: '0316888999',
        phone: pack.hotline,
        hotline: pack.hotline,
        email: pack.email,
        website: pack.website,
        address: pack.address,
        about: {
          vi: `${brandName} — hệ thống thương mại đa kênh, quản trị kho đa chi nhánh và CMS song ngữ.`,
          en: `${brandName} — omnichannel commerce, multi-branch warehouse, and bilingual CMS platform.`,
        },
        addresses: [
          {
            id: 'hq-hcm',
            label: { vi: 'Trụ sở chính TP.HCM', en: 'HCMC Headquarters' },
            address: { vi: pack.address, en: pack.address },
            fullAddress: { vi: pack.address, en: pack.address },
            phone: pack.hotline,
            email: pack.email,
            mapEmbed: null,
            isDefault: true,
            isActive: true,
            sortOrder: 0,
          },
          {
            id: 'branch-hn',
            label: { vi: 'Chi nhánh Hà Nội', en: 'Hanoi Branch' },
            address: { vi: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', en: '115 Tran Duy Hung, Cau Giay, Hanoi' },
            fullAddress: { vi: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội', en: '115 Tran Duy Hung, Cau Giay, Hanoi' },
            phone: '024 3788 5566',
            email: 'hanoi@tm-admin.local',
            mapEmbed: null,
            isDefault: false,
            isActive: true,
            sortOrder: 1,
          },
          {
            id: 'branch-dn',
            label: { vi: 'Chi nhánh Đà Nẵng', en: 'Da Nang Branch' },
            address: { vi: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', en: '42 Nguyen Van Linh, Hai Chau, Da Nang' },
            fullAddress: { vi: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng', en: '42 Nguyen Van Linh, Hai Chau, Da Nang' },
            phone: '0236 399 3003',
            email: 'danang@tm-admin.local',
            mapEmbed: null,
            isDefault: false,
            isActive: true,
            sortOrder: 2,
          },
        ],
        logoUrl: '/tenants/default/logo.svg',
        logo: '/tenants/default/logo.svg',
        favicon: '/tenants/default/favicon.svg',
        coverImage:
          CURATED_DEMO_IMAGES.find((img) => img.key === 'banner-office')?.url ??
          CURATED_DEMO_IMAGES[0].url,
        workingHours: 'Thứ 2 – Thứ 7: 08:00 – 18:00 (Hỗ trợ online 24/7)',
        businessLicense: '0316888999 — Cấp bởi Sở KH&ĐT TP.HCM',
        bankInfo: {
          bankName: 'Vietcombank (VCB)',
          accountNumber: '0071001234567',
          accountHolder: pack.legalName,
          branch: 'Chi nhánh TP.HCM',
        },
        socialLinks: {
          facebook: 'https://facebook.com/tmadmin.demo',
          zalo: 'https://zalo.me/19006886',
          youtube: 'https://youtube.com/@tmadmin-demo',
          instagram: 'https://instagram.com/tmadmin.demo',
          linkedin: 'https://linkedin.com/company/tmadmin-demo',
        },
        seoDefaults: {
          metaTitle: `${brandName} — Quản trị Thương mại đa kênh & CMS`,
          metaDescription: `${brandName} cung cấp nền tảng quản trị sản phẩm, đơn hàng, kho đa chi nhánh và nội dung song ngữ.`,
          ogImage:
            CURATED_DEMO_IMAGES.find((img) => img.key === 'banner-hero')?.url ??
            CURATED_DEMO_IMAGES[0].url,
          footerNote: `© ${new Date().getFullYear()} ${brandName}. Bản dữ liệu demo phục vụ kiểm thử.`,
        },
      };

      const compDelta = createDelta('companies');
      if (existingCompany) {
        const existingDoc = existingCompany as Record<string, unknown>;
        const shouldReplaceCompany =
          isLegacySenTuanCompany(existingDoc) ||
          mode === 'refresh_seeded' ||
          Boolean(rawOptions.refreshCoreCompany) ||
          existingDoc._seedTag === SEED_TAG;
        compDelta.totalProcessed = 1;
        if (shouldReplaceCompany) {
          if (mode !== 'dry_run') {
            await db.collection('companies').updateOne(
              { _id: existingCompany._id },
              {
                $set: {
                  ...demoCompanyPayload,
                  key:
                    typeof existingCompany.key === 'string' && existingCompany.key.trim()
                      ? existingCompany.key
                      : 'primary',
                  _seedTag: SEED_TAG,
                  updatedAt: now,
                },
                $unset: LEGACY_COMPANY_UNSET_FIELDS,
              }
            );
          }
          compDelta.updated = 1;
        } else {
          compDelta.skipped = 1;
        }
      } else {
        await applySeedRecord(
          db,
          'companies',
          { key: 'primary' },
          demoCompanyPayload,
          mode,
          compDelta,
          { moduleId, industry, protectedCore: true }
        );
      }
      deltas.push(compDelta);

      const cfgDelta = createDelta('system_configs');
      if (configCount > 0) {
        cfgDelta.totalProcessed = 1;
        cfgDelta.skipped = 1;
      } else {
        await applySeedRecord(
          db,
          'system_configs',
          { key: 'primary' },
          {
            key: 'primary',
            defaultEditor: 'tiptap',
            defaultLocale: 'vi',
            defaultAdminLocale: 'vi',
            urlStrategy: 'prefix_except_default',
            timezone: 'Asia/Ho_Chi_Minh',
            dateFormat: 'DD/MM/YYYY',
            timeFormat: '24h',
            firstDayOfWeek: 'monday',
            numberLocale: 'vi-VN',
            measurementUnit: 'metric',
            currencyCode: 'VND',
            currencySymbol: '₫',
            currencyPosition: 'suffix',
            decimalPlaces: 0,
            roundingMode: 'round',
            currencies: [
              { code: 'VND', name: 'Việt Nam Đồng', symbol: '₫', exchangeRate: 1, decimalPlaces: 0, isBase: true, enabled: true },
              { code: 'USD', name: 'US Dollar', symbol: '$', exchangeRate: 25400, decimalPlaces: 2, isBase: false, enabled: true },
            ],
            taxRatePercent: 8,
            taxIncludedInPrice: true,
          },
          mode,
          cfgDelta,
          { moduleId, industry, protectedCore: true }
        );
      }
      deltas.push(cfgDelta);
    }

    if (moduleId === 'roles_rbac') {
      const roleDelta = createDelta('roles');
      const fullActions = ['view', 'create', 'edit', 'delete', 'export'];
      const adminActions = ['view', 'create', 'edit', 'export'];
      const allModules = [
        'orders', 'shipping', 'pos', 'products', 'inventory', 'customers',
        'promotions', 'purchasing', 'finance', 'staff', 'content', 'audit',
        'workspace_settings', 'settings',
      ];
      const rootMatrix = Object.fromEntries(allModules.map((m) => [m, [...fullActions]]));
      const adminMatrix = Object.fromEntries(allModules.map((m) => [m, [...adminActions]]));
      const roles = [
        {
          code: 'root',
          name: 'Siêu quản trị (Root)',
          description: 'Quyền tối cao duy nhất được xóa vĩnh viễn dữ liệu và truy cập Seed Studio.',
          isSystem: true,
          memberCount: 1,
          permissions: rootMatrix,
        },
        {
          code: 'admin',
          name: 'Quản trị hệ thống',
          description: 'Điều hành toàn bộ phân hệ, phân quyền và cấu hình (không gồm xóa vĩnh viễn & Seed Studio).',
          isSystem: true,
          memberCount: 1,
          permissions: adminMatrix,
        },
        {
          code: 'manager',
          name: 'Quản lý vận hành',
          description: 'Quản lý đơn hàng, kho, báo giá, khách hàng, khuyến mãi và báo cáo doanh thu.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            orders: ['view', 'create', 'edit', 'export'],
            shipping: ['view', 'create', 'edit', 'export'],
            pos: ['view', 'create'],
            products: ['view', 'create', 'edit', 'export'],
            inventory: ['view', 'create', 'edit', 'export'],
            customers: ['view', 'create', 'edit', 'export'],
            promotions: ['view', 'create', 'edit'],
            purchasing: ['view', 'create', 'edit'],
            finance: ['view', 'export'],
            staff: ['view'],
            content: ['view', 'create', 'edit'],
            audit: ['view'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'staff',
          name: 'Nhân viên bán hàng',
          description: 'Xử lý bán hàng POS, đơn hàng, báo giá, chăm sóc khách hàng và nội dung.',
          isSystem: true,
          memberCount: 2,
          permissions: {
            orders: ['view', 'create', 'edit'],
            shipping: ['view', 'create'],
            pos: ['view', 'create'],
            products: ['view'],
            inventory: ['view'],
            customers: ['view', 'create', 'edit'],
            promotions: ['view'],
            content: ['view', 'create', 'edit'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'warehouse',
          name: 'Thủ kho & Nhập hàng',
          description: 'Kiểm soát tồn kho, điều chuyển kho, nhập hàng và đóng gói vận đơn.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            products: ['view', 'edit'],
            inventory: ['view', 'create', 'edit', 'export'],
            purchasing: ['view', 'create', 'edit'],
            shipping: ['view', 'create', 'edit'],
            orders: ['view', 'edit'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'accountant',
          name: 'Kế toán & Tài chính',
          description: 'Quản lý thu chi, công nợ, chấm công và bảng lương.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            finance: ['view', 'create', 'edit', 'export'],
            orders: ['view', 'export'],
            purchasing: ['view', 'export'],
            staff: ['view', 'edit', 'export'],
            customers: ['view'],
            workspace_settings: ['view'],
          },
        },
        {
          code: 'content_approver',
          name: 'Duyệt nội dung',
          description: 'Kiểm duyệt và xuất bản bài viết, trang tĩnh, thông báo.',
          isSystem: false,
          memberCount: 1,
          permissions: { content: ['view', 'edit', 'export'], workspace_settings: ['view'] },
        },
        {
          code: 'content_editor',
          name: 'Biên tập viên nội dung',
          description: 'Quản lý biên tập, SEO, menu và thư viện media.',
          isSystem: false,
          memberCount: 1,
          permissions: { content: ['view', 'create', 'edit'], workspace_settings: ['view'] },
        },
        {
          code: 'content_writer',
          name: 'Người viết nội dung',
          description: 'Soạn thảo bài viết blog nháp và cập nhật nội dung cơ bản.',
          isSystem: false,
          memberCount: 1,
          permissions: { content: ['view', 'create'] },
        },
        {
          code: 'product_manager',
          name: 'Quản lý sản phẩm',
          description: 'Quản trị danh mục, thuộc tính, tùy chọn, biến thể và bảng giá SKU.',
          isSystem: false,
          memberCount: 1,
          permissions: {
            products: ['view', 'create', 'edit', 'export'],
            inventory: ['view'],
            promotions: ['view', 'create', 'edit'],
            content: ['view', 'create'],
          },
        },
        {
          code: 'hr_manager',
          name: 'Quản lý nhân sự',
          description: 'Quản lý hồ sơ nhân viên, chấm công và đề xuất bảng lương.',
          isSystem: false,
          memberCount: 1,
          permissions: { staff: ['view', 'create', 'edit', 'export'], workspace_settings: ['view'] },
        },
        {
          code: 'customer',
          name: 'Khách hàng (Portal)',
          description: 'Cổng tự phục vụ xem đơn hàng, báo giá và tích điểm thành viên.',
          isSystem: true,
          memberCount: 0,
          permissions: {},
        },
        {
          code: 'supplier',
          name: 'Nhà cung cấp (Portal)',
          description: 'Cổng tự phục vụ theo dõi PO và đối chiếu công nợ.',
          isSystem: true,
          memberCount: 0,
          permissions: {},
        },
      ];

      for (const role of roles) {
        await applySeedRecord(db, 'roles', { code: role.code }, role, mode, roleDelta, {
          moduleId,
          industry,
          protectedCore: true,
        });
      }
      if (mode !== 'dry_run') {
        await batcher.flush('roles');
        await db.collection('roles').updateOne(
          { code: 'admin' },
          { $set: { permissions: adminMatrix, updatedAt: now } }
        );
      }
      deltas.push(roleDelta);
    }

    if (moduleId === 'demo_accounts') {
      const { delta, generated } = await seedOptInDemoAccounts(
        db,
        mode,
        Boolean(rawOptions.includeDemoAccounts)
      );
      if (generated.length > 0) {
        generatedDemoAccounts.push(...generated);
      }
      deltas.push(delta);
    }

    if (moduleId === 'catalog_taxonomy') {
      const taxonomyDeltas = await seedCatalogTaxonomy(db, mode, industry, applySeedRecord);
      deltas.push(...taxonomyDeltas);
    }

    if (moduleId === 'warehouses_suppliers') {
      const whDelta = createDelta('warehouses');
      const warehouses = [
        {
          code: 'WH-HCM',
          name: `Kho Tổng TP.HCM — ${brandName}`,
          branchType: 'main',
          address: pack.address,
          manager: 'Trần Quốc Bảo',
          phone: '0909 111 222',
          active: true,
          isDefault: true,
        },
        {
          code: 'WH-HN',
          name: 'Kho Chi nhánh Hà Nội',
          branchType: 'branch',
          address: '115 Trần Duy Hưng, Cầu Giấy, Hà Nội',
          manager: 'Nguyễn Thu Hà',
          phone: '0912 333 444',
          active: true,
          isDefault: false,
        },
        {
          code: 'WH-DN',
          name: 'Cửa hàng Bán lẻ Đà Nẵng',
          branchType: 'retail',
          address: '42 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
          manager: 'Lê Minh Khang',
          phone: '0935 555 666',
          active: true,
          isDefault: false,
        },
      ];
      for (const wh of warehouses) {
        await applySeedRecord(db, 'warehouses', { code: wh.code }, wh, mode, whDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(whDelta);

      const supDelta = createDelta('suppliers');
      for (const sup of pack.suppliers) {
        await applySeedRecord(
          db,
          'suppliers',
          { supplierCode: sup.code },
          {
            supplierCode: sup.code,
            name: sup.name,
            contactName: sup.contactName,
            phone: sup.phone,
            email: sup.email,
            taxCode: sup.taxCode,
            address: sup.address,
            debtBalance: sup.debtBalance,
            note: sup.note,
            active: true,
          },
          mode,
          supDelta,
          { moduleId, industry }
        );
      }
      deltas.push(supDelta);
    }

    if (moduleId === 'catalog') {
      const catDelta = createDelta('categories');
      // Group categories by tree depth (0 = root, 1 = child, 2 = grandchild, ...) with cycle guard
      const byTypeSlug = new Map<string, (typeof pack.categories)[number]>();
      for (const c of pack.categories) {
        byTypeSlug.set(`${c.type}:${c.slugVi}`, c);
      }
      const getDepth = (c: (typeof pack.categories)[number], seen = new Set<string>()): number => {
        if (!c.parentSlugVi) return 0;
        const key = `${c.type}:${c.slugVi}`;
        if (seen.has(key)) return 0;
        seen.add(key);
        const parent = byTypeSlug.get(`${c.type}:${c.parentSlugVi}`);
        return parent ? 1 + getDepth(parent, seen) : 0;
      };
      const categoriesByDepth = new Map<number, (typeof pack.categories)[number][]>();
      let maxDepth = 0;
      for (const c of pack.categories) {
        const depth = getDepth(c);
        if (depth > maxDepth) maxDepth = depth;
        const list = categoriesByDepth.get(depth) ?? [];
        list.push(c);
        categoriesByDepth.set(depth, list);
      }

      const catIdByTypeSlug = new Map<string, string>();
      const siblingSortCounters = new Map<string, number>();

      for (let depth = 0; depth <= maxDepth; depth++) {
        const levelItems = categoriesByDepth.get(depth) ?? [];
        if (levelItems.length === 0) continue;

        for (const c of levelItems) {
          const parentKey = c.parentSlugVi ? `${c.type}:${c.parentSlugVi}` : '';
          const parentId = parentKey ? (catIdByTypeSlug.get(parentKey) ?? null) : null;
          const siblingKey = `${c.type}:${parentId ?? 'root'}`;
          const sortOrder = (siblingSortCounters.get(siblingKey) ?? 0) + 1;
          siblingSortCounters.set(siblingKey, sortOrder);
          const slug = { vi: c.slugVi, en: c.slugEn };
          const catFolder = c.type === 'post' ? 'posts' : 'products';
          const catThumb =
            resolveDemoImageByKey(c.imageKey) ??
            pickDemoImageForKeyword(`${c.slugVi} ${c.slugEn} ${c.vi} ${c.en}`, sortOrder + depth, catFolder);
          const catDescription =
            c.type === 'post'
              ? {
                  vi: `Tổng hợp bài viết, phân tích và hướng dẫn chuyên sâu thuộc chuyên mục ${c.vi}.`,
                  en: `Curated articles, insights, and guides under ${c.en}.`,
                }
              : {
                  vi: `Danh mục ${c.vi} chính hãng tại ${brandName}, đầy đủ thông số, biến thể và bảo hành minh bạch.`,
                  en: `Official ${c.en} catalog at ${brandName} with transparent pricing, variants, and warranty.`,
                };
          await applySeedRecord(
            db,
            'categories',
            { type: c.type, 'slug.vi': c.slugVi },
            {
              type: c.type,
              name: { vi: c.vi, en: c.en },
              slug,
              slugIndex: buildSlugIndex(slug),
              description: catDescription,
              thumbnail: catThumb,
              parentId,
              sortOrder,
              active: true,
            },
            mode,
            catDelta,
            { moduleId, industry }
          );
        }

        if (mode !== 'dry_run') {
          await batcher.flush('categories');
        }
        const levelDocs = await db
          .collection('categories')
          .find({ type: { $in: ['product', 'post'] } })
          .project({ _id: 1, type: 1, 'slug.vi': 1 })
          .toArray();
        for (const doc of levelDocs) {
          const docType = String(doc.type ?? '');
          const viSlug = (doc.slug as Record<string, string> | undefined)?.vi;
          if (docType && viSlug && doc._id) {
            catIdByTypeSlug.set(`${docType}:${viSlug}`, doc._id.toString());
          }
        }
      }
      deltas.push(catDelta);

      const catIdBySlug = new Map<string, string>();
      for (const [key, id] of catIdByTypeSlug.entries()) {
        if (key.startsWith('product:')) {
          catIdBySlug.set(key.slice('product:'.length), id);
        }
      }

      const prodDelta = createDelta('products');
      const editionSuffixes = ['', ' Plus', ' Pro'];
      const editionSlugs = ['', '-plus', '-pro'];
      const targetProducts = scaleDef.counts.products;

      for (let i = 0; i < targetProducts; i++) {
        const tpl = pack.products[i % pack.products.length];
        const tier = Math.floor(i / pack.products.length);
        const suffix = editionSuffixes[tier % editionSuffixes.length] || (tier > 0 ? ` V${tier + 1}` : '');
        const slugSuffix = editionSlugs[tier % editionSlugs.length] || (tier > 0 ? `-v${tier + 1}` : '');
        const priceMultiplier = tier === 0 ? 1 : tier === 1 ? 1.15 : 1.3;
        const price = Math.round((tpl.price * priceMultiplier) / 10000) * 10000;
        const compareAtPrice = Math.round((tpl.compareAtPrice * priceMultiplier) / 10000) * 10000;
        const costPrice = Math.round((tpl.costPrice * priceMultiplier) / 10000) * 10000;

        // Guarantee realistic low-stock and out-of-stock samples for dashboard alerts
        let stock = randInt(rng, 18, 95);
        let lowStockThreshold = 10;
        let status: 'active' | 'out_of_stock' = 'active';
        if (i === 2) {
          stock = 6;
          lowStockThreshold = 10;
        } else if (i === targetProducts - 1 && targetProducts >= 4) {
          stock = 0;
          lowStockThreshold = 5;
          status = 'out_of_stock';
        }

        const sku = `${tpl.skuPrefix}-${String(i + 1).padStart(3, '0')}`;
        const slug = {
          vi: `${tpl.slugVi}${slugSuffix}`,
          en: `${tpl.slugEn}${slugSuffix}`,
        };

        // Guarantee realistic variable products (21+ on full_showcase)
        const shouldBeVariable =
          tpl.tags.includes('variant') ||
          (targetProducts >= 60 ? i % 3 === 1 && i < 63 : i % 3 === 1);

        const catNameBySlug = new Map<string, string>();
        for (const c of pack.categories) {
          if (c.type === 'product') catNameBySlug.set(c.slugVi, c.vi);
        }
        const leafSlugByProdSlug: Record<string, string> = {
          'dien-thoai-nova-x1-pro': 'smartphone-cao-cap',
          'tai-nghe-chong-on-khong-day': 'tai-nghe-khong-day',
          'ghe-van-phong-cong-thai-hoc': 'ghe-cong-thai-hoc',
          'dong-ho-thong-minh-fitpulse-gps': 'thiet-bi-deo-tay',
          'ao-thun-cotton-huu-co': 'ao-nam',
          'ao-khoac-da-co-dien': 'ao-nam',
          'giay-chay-bo-velocity': 'chay-bo-fitness',
          'ban-lam-viec-go-soi-140cm': 'ban-lam-viec',
          'bo-duong-da-thao-moc-3-buoc': 'serum-duong-am',
        };
        const targetCategorySlug =
          leafSlugByProdSlug[tpl.slugVi] && catIdBySlug.has(leafSlugByProdSlug[tpl.slugVi])
            ? leafSlugByProdSlug[tpl.slugVi]
            : tpl.categorySlugVi;
        const resolvedCategoryName =
          catNameBySlug.get(targetCategorySlug) ?? tpl.categoryNameVi;

        const productNameVi = `${tpl.vi}${suffix}`;
        const productNameEn = `${tpl.en}${suffix}`;

        const richMeta = buildRichProductMeta({
          sku,
          nameVi: productNameVi,
          nameEn: productNameEn,
          basePrice: price,
          baseCompareAt: compareAtPrice,
          baseCost: costPrice,
          seedNumber,
          index: i,
          tags: tpl.tags,
          categorySlugVi: targetCategorySlug,
          imageKey: tpl.imageKey,
          galleryKeys: tpl.galleryKeys,
          stock,
          shouldBeVariable,
        });

        await applySeedRecord(
          db,
          'products',
          { sku },
          {
            sku,
            barcode: richMeta.barcode,
            uom: tpl.uom,
            productType: richMeta.productType,
            name: {
              vi: productNameVi,
              en: productNameEn,
            },
            slug,
            slugIndex: buildSlugIndex(slug),
            description: {
              vi: tpl.descVi,
              en: tpl.descEn,
            },
            categoryId: catIdBySlug.get(targetCategorySlug) ?? '',
            categoryName: resolvedCategoryName,
            price,
            compareAtPrice,
            costPrice,
            lastImportPrice: costPrice,
            stock: richMeta.computedStock,
            lowStockThreshold,
            manageStock: richMeta.manageStock,
            hasImei: richMeta.hasImei,
            shipping: richMeta.shipping,
            seo: richMeta.seo,
            tags: [...tpl.tags, ...(i === 2 ? ['low-stock'] : [])],
            status,
            editorPreference: 'tiptap',
            thumbnail: richMeta.thumbnail,
            gallery: richMeta.gallery,
            prices: richMeta.prices,
            attributes: richMeta.attributes,
            options: richMeta.options,
            variants: richMeta.variants,
          },
          mode,
          prodDelta,
          { moduleId, industry }
        );
      }
      deltas.push(prodDelta);
    }

    if (moduleId === 'customers_crm') {
      const segDelta = createDelta('customer_segments');
      const segments = [
        {
          code: 'RETAIL',
          title: 'Khách lẻ tiêu chuẩn',
          description: 'Khách hàng mua lẻ tại cửa hàng hoặc website.',
          defaultDiscountPercent: 0,
          freeShipping: false,
          autoJoinCriteria: { minSpent: 0, minOrders: 0 },
          sort: 1,
          active: true,
        },
        {
          code: 'VIP',
          title: 'Thành viên VIP',
          description: 'Ưu đãi 5% tự động và miễn phí giao hàng toàn quốc.',
          defaultDiscountPercent: 5,
          freeShipping: true,
          autoJoinCriteria: { minSpent: 15000000, minOrders: 3 },
          sort: 2,
          active: true,
        },
        {
          code: 'WHOLESALE',
          title: 'Đại lý / Doanh nghiệp B2B',
          description: 'Chiết khấu 10% cho đơn hàng doanh nghiệp số lượng lớn.',
          defaultDiscountPercent: 10,
          freeShipping: true,
          autoJoinCriteria: { minSpent: 50000000, minOrders: 2 },
          sort: 3,
          active: true,
        },
      ];
      for (const seg of segments) {
        await applySeedRecord(db, 'customer_segments', { code: seg.code }, seg, mode, segDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(segDelta);

      const cusDelta = createDelta('customers');
      const fullCustomerPool = [...VIETNAMESE_CUSTOMERS_POOL, ...SHOWCASE_EXTENDED_CUSTOMERS];
      const targetCustomers = Math.min(fullCustomerPool.length, scaleDef.counts.customers);
      for (let i = 0; i < targetCustomers; i++) {
        const c = fullCustomerPool[i];
        const customerCode = `CUS-${String(i + 1).padStart(3, '0')}`;
        const segmentCode = c.segment.toUpperCase();
        const totalOrders = c.segment === 'wholesale' ? randInt(rng, 3, 8) : c.segment === 'vip' ? randInt(rng, 2, 5) : randInt(rng, 1, 3);
        const totalSpent = totalOrders * randInt(rng, 15, 110) * 100000;
        const isOrg =
          c.name.startsWith('Công ty') ||
          c.name.startsWith('Tập đoàn') ||
          c.name.startsWith('Chuỗi');
        const addressParts = c.address.split(',').map((s) => s.trim());
        const city = addressParts[addressParts.length - 1] || 'TP.HCM';
        const district = addressParts.length >= 2 ? addressParts[addressParts.length - 2] : '';
        const street = addressParts[0] || c.address;
        await applySeedRecord(
          db,
          'customers',
          { customerCode },
          {
            customerCode,
            name: c.name,
            phone: c.phone,
            email: c.email,
            avatar: isOrg ? '' : pickDemoAvatar(i),
            gender: isOrg ? '' : i % 2 === 0 ? 'male' : 'female',
            birthday: isOrg ? '' : `199${i % 8}-${String((i % 12) + 1).padStart(2, '0')}-${String(((i * 3) % 27) + 1).padStart(2, '0')}`,
            segment: c.segment,
            segmentCode,
            loyaltyPoints: Math.floor(totalSpent / 50000),
            address: c.address,
            addresses: [
              {
                id: `${customerCode.toLowerCase()}-addr-1`,
                label: isOrg ? 'Văn phòng chính' : 'Địa chỉ mặc định',
                recipientName: c.name,
                phone: c.phone,
                street,
                ward: '',
                district,
                city,
                country: 'Vietnam',
                isDefault: true,
              },
            ],
            bankAccounts:
              c.segment === 'wholesale' || c.segment === 'vip'
                ? [
                    {
                      bankName: i % 2 === 0 ? 'Vietcombank' : 'Techcombank',
                      accountNumber: `007100${String(2345000 + i * 73)}`,
                      accountHolder: c.name,
                      branch: city,
                      isDefault: true,
                    },
                  ]
                : [],
            socialLinks: {
              zalo: c.phone.replace(/\s+/g, ''),
              facebook: `https://facebook.com/${customerCode.toLowerCase()}.demo`,
              website: isOrg ? `https://${customerCode.toLowerCase()}.demo.local` : '',
              instagram: '',
              linkedin: '',
            },
            totalOrders,
            totalSpent,
            note:
              c.segment === 'wholesale'
                ? 'Xuất hóa đơn VAT điện tử, ưu tiên công nợ 15 ngày.'
                : c.segment === 'vip'
                  ? 'Khách hàng thân thiết — ưu tiên giao nhanh trong ngày.'
                  : 'Khách mua lẻ qua website và cửa hàng.',
            active: true,
          },
          mode,
          cusDelta,
          { moduleId, industry }
        );
      }
      deltas.push(cusDelta);

      const inqDelta = createDelta('inquiries');
      const inqStatuses = ['new', 'in_progress', 'resolved'] as const;
      for (let i = 0; i < scaleDef.counts.inquiries; i++) {
        const c = VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length];
        const ticketCode = `INQ-${year}-${String(i + 1).padStart(4, '0')}`;
        const isWholesale = i % 2 === 0;
        await applySeedRecord(
          db,
          'inquiries',
          { ticketCode },
          {
            ticketCode,
            type: isWholesale ? 'wholesale' : 'support',
            customerName: c.name,
            phone: c.phone,
            email: c.email,
            company: isWholesale ? c.name : '',
            subject: isWholesale
              ? pack.inquirySubject
              : `Hỗ trợ kiểm tra tình trạng đơn hàng tại ${brandName} #${i + 1}`,
            message: isWholesale
              ? pack.inquiryMessage
              : 'Nhờ bộ phận CSKH kiểm tra tiến độ giao hàng và hỗ trợ xuất hóa đơn điện tử.',
            priority: isWholesale ? 'high' : 'normal',
            status: inqStatuses[i % inqStatuses.length],
            assignee: isWholesale ? 'Nguyễn Ngọc Linh' : 'Phạm Hoàng Minh',
            internalNote: i === 1 ? 'Đã liên hệ khách hàng xác nhận khung giờ giao.' : '',
            source: isWholesale ? 'website' : 'portal',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 1)),
          },
          mode,
          inqDelta,
          { moduleId, industry }
        );
      }
      deltas.push(inqDelta);
    }

    if (moduleId === 'sales_orders') {
      const promoDelta = createDelta('promotions');
      const promotions = [
        {
          code: 'WELCOME10',
          name: 'Giảm 10% cho đơn hàng đầu tiên',
          discountType: 'percent',
          discountValue: 10,
          maxDiscount: 500000,
          minOrderValue: 1000000,
          channel: 'website',
          maxUses: 200,
          usedCount: randInt(rng, 10, 40),
          startsAt: ymd(daysAgo(15)),
          endsAt: ymd(daysAgo(-45)),
          status: 'active',
          note: `Ưu đãi chào mừng khách mới tại ${brandName}.`,
        },
        {
          code: 'VIP200K',
          name: 'Voucher tri ân thành viên VIP 200.000đ',
          discountType: 'fixed',
          discountValue: 200000,
          maxDiscount: 200000,
          minOrderValue: 2500000,
          channel: 'all',
          maxUses: 100,
          usedCount: randInt(rng, 5, 25),
          startsAt: ymd(daysAgo(10)),
          endsAt: ymd(daysAgo(-60)),
          status: 'active',
          note: 'Áp dụng tại cả POS và Website.',
        },
        {
          code: 'FREESHIP',
          name: 'Miễn phí vận chuyển toàn quốc',
          discountType: 'free_shipping',
          discountValue: 0,
          maxDiscount: 50000,
          minOrderValue: 1500000,
          channel: 'all',
          maxUses: 0,
          usedCount: randInt(rng, 18, 60),
          startsAt: ymd(daysAgo(30)),
          endsAt: ymd(daysAgo(-90)),
          status: 'active',
          note: 'Hỗ trợ tối đa 50.000đ phí vận chuyển.',
        },
      ];
      for (const promo of promotions) {
        await applySeedRecord(db, 'promotions', { code: promo.code }, promo, mode, promoDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(promoDelta);

      // Pull available products & customers (falls back gracefully on dry_run before insert)
      const [dbProducts, dbCustomers] = await Promise.all([
        db
          .collection('products')
          .find({})
          .project({ _id: 1, sku: 1, name: 1, uom: 1, price: 1, costPrice: 1 })
          .limit(100)
          .toArray(),
        db
          .collection('customers')
          .find({})
          .project({ _id: 1, customerCode: 1, name: 1, phone: 1, email: 1, segment: 1, address: 1 })
          .limit(40)
          .toArray(),
      ]);

      const fallbackProducts = pack.products.map((p, idx) => ({
        _id: '',
        sku: `${p.skuPrefix}-${String(idx + 1).padStart(3, '0')}`,
        name: { vi: p.vi },
        uom: p.uom,
        price: p.price,
        costPrice: p.costPrice,
      }));
      const productPool = dbProducts.length > 0 ? dbProducts : fallbackProducts;
      const customerPool =
        dbCustomers.length > 0
          ? dbCustomers
          : VIETNAMESE_CUSTOMERS_POOL.map((c, idx) => ({
              _id: '',
              customerCode: `CUS-${String(idx + 1).padStart(3, '0')}`,
              name: c.name,
              phone: c.phone,
              email: c.email,
              segment: c.segment,
              address: c.address,
            }));

      const ordDelta = createDelta('orders');
      const channels = ['website', 'pos', 'wholesale', 'admin'] as const;
      const statuses = ['completed', 'completed', 'completed', 'shipping', 'processing', 'pending'] as const;

      for (let i = 0; i < scaleDef.counts.orders; i++) {
        const cust = customerPool[i % customerPool.length];
        const lineCount = randInt(rng, 1, 2);
        const items: Array<{
          productId: string;
          sku: string;
          productName: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
        }> = [];
        let subtotal = 0;

        for (let li = 0; li < lineCount; li++) {
          const prod = productPool[(i + li * 2) % productPool.length];
          const qty = cust.segment === 'wholesale' ? randInt(rng, 2, 5) : randInt(rng, 1, 2);
          const unitPrice = Number(prod.price) || 500000;
          const lineTotal = unitPrice * qty;
          subtotal += lineTotal;
          const prodName =
            typeof prod.name === 'object' && prod.name !== null
              ? String((prod.name as Record<string, string>).vi || prod.sku)
              : String(prod.name || prod.sku);
          items.push({
            productId: prod._id ? String(prod._id) : '',
            sku: String(prod.sku),
            productName: prodName,
            quantity: qty,
            unitPrice,
            lineTotal,
          });
        }

        const discount = cust.segment === 'wholesale' ? Math.round(subtotal * 0.05) : cust.segment === 'vip' ? Math.min(200000, Math.round(subtotal * 0.05)) : 0;
        const total = Math.max(0, subtotal - discount);
        const status = statuses[i % statuses.length];
        const paymentStatus = status === 'completed' || status === 'shipping' ? 'paid' : status === 'processing' ? 'partial' : 'unpaid';
        const paidAmount = paymentStatus === 'paid' ? total : paymentStatus === 'partial' ? Math.round(total * 0.5) : 0;
        const offsetDays = Math.floor((i * dateRangeDays) / Math.max(1, scaleDef.counts.orders));
        const createdAt = daysAgo(offsetDays);
        const orderCode = `ORD-${year}-${String(i + 1).padStart(4, '0')}`;

        await applySeedRecord(
          db,
          'orders',
          { orderCode },
          {
            orderCode,
            orderType:
              cust.segment === 'wholesale' && i % 2 === 0
                ? 'project_tender'
                : cust.segment === 'wholesale'
                  ? 'wholesale'
                  : 'retail',
            customerName: String(cust.name),
            customerPhone: String(cust.phone || ''),
            customerEmail: String(cust.email || ''),
            channel: cust.segment === 'wholesale' ? 'wholesale' : channels[i % channels.length],
            items,
            subtotal,
            discount,
            total,
            paidAmount,
            paymentStatus,
            status,
            note:
              status === 'completed'
                ? 'Đã bàn giao và đối soát thanh toán.'
                : cust.segment === 'wholesale' && i % 2 === 0
                  ? 'Đơn hàng dự án/thầu nhiều đợt giao (Seed Studio).'
                  : 'Đơn hàng mẫu tạo từ Seed Studio.',
            createdAt,
            updatedAt: createdAt,
          },
          mode,
          ordDelta,
          { moduleId, industry }
        );
      }
      deltas.push(ordDelta);

      const quotDelta = createDelta('quotations');
      const quotStatuses = ['sent', 'draft', 'accepted'] as const;
      for (let i = 0; i < scaleDef.counts.quotations; i++) {
        const cust = customerPool[i % customerPool.length];
        const prod = productPool[i % productPool.length];
        const qty = randInt(rng, 3, 10);
        const unitPrice = Math.round((Number(prod.price) || 1000000) * 0.95);
        const costPrice = Number(prod.costPrice) || Math.round(unitPrice * 0.65);
        const subtotal = unitPrice * qty;
        const discount = Math.round(subtotal * 0.05);
        const total = subtotal - discount;
        const estimatedCost = costPrice * qty;
        const prodName =
          typeof prod.name === 'object' && prod.name !== null
            ? String((prod.name as Record<string, string>).vi || prod.sku)
            : String(prod.name || prod.sku);
        const code = `BG-${year}-${String(i + 1).padStart(4, '0')}`;

        await applySeedRecord(
          db,
          'quotations',
          { code },
          {
            code,
            title: `Báo giá ${qty} ${prod.uom || 'bộ'} ${prodName}`,
            customerId: cust._id ? String(cust._id) : '',
            customerName: String(cust.name),
            customerPhone: String(cust.phone || ''),
            customerEmail: String(cust.email || ''),
            channel: 'admin',
            status: quotStatuses[i % quotStatuses.length],
            items: [
              {
                productId: prod._id ? String(prod._id) : '',
                sku: String(prod.sku),
                productName: prodName,
                uom: String(prod.uom || 'Chiếc'),
                quantity: qty,
                unitPrice,
                costPrice,
                lineTotal: subtotal,
              },
            ],
            subtotal,
            discount,
            shippingFee: 0,
            total,
            estimatedCost,
            estimatedProfit: total - estimatedCost,
            validUntil: daysAgo(-14),
            note: 'Báo giá đã bao gồm VAT 8% theo cấu hình hệ thống.',
            version: 1,
            createdBy: 'Nguyễn Ngọc Linh',
            createdAt: daysAgo(Math.min(dateRangeDays, i * 2 + 1)),
          },
          mode,
          quotDelta,
          { moduleId, industry }
        );
      }
      deltas.push(quotDelta);
    }

    if (moduleId === 'inventory_purchasing') {
      const [dbWarehouses, dbSuppliers, dbProducts] = await Promise.all([
        db.collection('warehouses').find({}).project({ _id: 1, code: 1, name: 1 }).toArray(),
        db.collection('suppliers').find({}).project({ _id: 1, name: 1 }).toArray(),
        db
          .collection('products')
          .find({})
          .project({ _id: 1, sku: 1, name: 1, costPrice: 1, stock: 1 })
          .limit(20)
          .toArray(),
      ]);

      const whMain = dbWarehouses.find((w) => w.code === 'WH-HCM') ?? dbWarehouses[0];
      const whHn = dbWarehouses.find((w) => w.code === 'WH-HN') ?? dbWarehouses[1] ?? whMain;

      const poDelta = createDelta('purchase_orders');
      const movDelta = createDelta('stock_movements');

      for (let i = 0; i < scaleDef.counts.purchaseOrders; i++) {
        const sup = dbSuppliers[i % Math.max(1, dbSuppliers.length)];
        const prod = dbProducts[i % Math.max(1, dbProducts.length)];
        const tplProd = pack.products[i % pack.products.length];
        const qty = randInt(rng, 10, 30);
        const unitCost = Number(prod?.costPrice) || tplProd.costPrice;
        const total = qty * unitCost;
        const isReceived = i % 2 === 0;
        const poCode = `PO-${year}-${String(i + 1).padStart(4, '0')}`;
        const prodName =
          prod && typeof prod.name === 'object' && prod.name !== null
            ? String((prod.name as Record<string, string>).vi)
            : tplProd.vi;
        const sku = String(prod?.sku || `${tplProd.skuPrefix}-${String(i + 1).padStart(3, '0')}`);

        await applySeedRecord(
          db,
          'purchase_orders',
          { poCode },
          {
            poCode,
            supplierId: sup?._id ? String(sup._id) : '',
            supplierName: String(sup?.name || pack.suppliers[0].name),
            warehouseId: whMain?._id ? String(whMain._id) : '',
            warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
            items: [
              {
                productId: prod?._id ? String(prod._id) : '',
                sku,
                productName: prodName,
                quantity: qty,
                receivedQuantity: isReceived ? qty : 0,
                unitCost,
                lineTotal: total,
              },
            ],
            total,
            status: isReceived ? 'received' : 'ordered',
            receivedAt: isReceived ? daysAgo(Math.min(dateRangeDays, i + 2)) : null,
            note: isReceived ? 'Đã kiểm đếm đủ và nhập kho tổng.' : 'Đang chờ nhà cung cấp giao hàng.',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 4)),
          },
          mode,
          poDelta,
          { moduleId, industry }
        );

        // Matching stock movement for each PO + transfer sample
        const movementCode = `STK-${year}-${String(i + 1).padStart(4, '0')}`;
        const mvType = i % 3 === 0 ? 'import' : i % 3 === 1 ? 'export' : 'transfer';
        await applySeedRecord(
          db,
          'stock_movements',
          { movementCode },
          {
            movementCode,
            type: mvType,
            productId: prod?._id ? String(prod._id) : '',
            productSku: sku,
            productName: prodName,
            warehouseId: whMain?._id ? String(whMain._id) : '',
            warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
            toWarehouseId: mvType === 'transfer' && whHn?._id ? String(whHn._id) : '',
            toWarehouseName: mvType === 'transfer' ? String(whHn?.name || 'Kho Chi nhánh Hà Nội') : '',
            quantityDelta: mvType === 'import' ? qty : -Math.min(qty, 8),
            balanceAfter: Math.max(0, Number(prod?.stock ?? 30)),
            referenceCode: mvType === 'import' ? poCode : `ORD-${year}-0001`,
            note:
              mvType === 'import'
                ? `Nhập kho theo phiếu ${poCode}`
                : mvType === 'transfer'
                  ? 'Điều chuyển tồn kho bổ sung chi nhánh'
                  : 'Xuất bán theo đơn hàng mẫu',
            actor: 'Trần Quốc Bảo',
            createdAt: daysAgo(Math.min(dateRangeDays, i + 1)),
          },
          mode,
          movDelta,
          { moduleId, industry }
        );
      }
      const wsDelta = await seedWarehouseStocks(db, mode, industry, applySeedRecord);
      deltas.push(wsDelta, poDelta, movDelta);
    }

    if (moduleId === 'delivery_dispatch') {
      const dispatchDeltas = await seedDeliveryDispatch(
        db,
        mode,
        industry,
        year,
        scaleDef,
        applySeedRecord,
        batcher.flush
      );
      deltas.push(...dispatchDeltas);
    }

    if (moduleId === 'shipping') {
      const carDelta = createDelta('shipping_carriers');
      const carriers = SHIPPING_CARRIER_PRESETS.map((preset) => ({
        code: preset.code,
        title: preset.title,
        logo: '',
        environment: 'sandbox',
        isConnected: preset.isInternal ? true : false,
        isActive: true,
        isDefault: preset.code === 'ghn',
        rateCard: { ...preset.rateCard },
        settings: { ...preset.settings },
      }));
      for (const car of carriers) {
        await applySeedRecord(db, 'shipping_carriers', { code: car.code }, car, mode, carDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(carDelta);

      const shipDelta = createDelta('shipments');
      const dbOrders = await db
        .collection('orders')
        .find({})
        .project({ _id: 1, orderCode: 1, customerName: 1, customerPhone: 1, paymentStatus: 1, total: 1 })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray();
      const targetShipments = Math.max(2, Math.min(8, Math.ceil(scaleDef.counts.orders / 2)));

      for (let i = 0; i < targetShipments; i++) {
        const ord = dbOrders[i % Math.max(1, dbOrders.length)];
        const car = carriers[i % carriers.length];
        const status = i % 3 === 0 ? 'delivered' : i % 3 === 1 ? 'delivering' : 'picked';
        const code = `VD-${year}-${String(i + 1).padStart(4, '0')}`;
        const orderCode = String(ord?.orderCode || `ORD-${year}-${String(i + 1).padStart(4, '0')}`);

        await applySeedRecord(
          db,
          'shipments',
          { code },
          {
            code,
            orderId: ord?._id ? String(ord._id) : '',
            orderCode,
            carrierCode: car.code,
            carrierName: car.title,
            trackingNumber: `${car.code.toUpperCase()}-${year}-${88100 + i}`,
            status,
            customerName: String(ord?.customerName || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].name),
            customerPhone: String(ord?.customerPhone || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].phone),
            shippingAddress: VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].address,
            weight: randInt(rng, 500, 8000),
            codAmount: ord?.paymentStatus === 'paid' ? 0 : Number(ord?.total || 1200000),
            shippingFee: car.rateCard.baseFee,
            payer: 'shop',
            note: status === 'delivered' ? 'Đã giao thành công.' : 'Đang luân chuyển theo tuyến.',
            trackingLogs: [
              {
                timestamp: daysAgo(Math.min(dateRangeDays, i + 2)),
                status: 'picked',
                rawStatus: 'picked',
                location: 'Kho Tổng TP.HCM',
                description: 'Đơn vị vận chuyển đã lấy hàng tại kho',
                source: 'manual',
              },
              ...(status !== 'picked'
                ? [
                    {
                      timestamp: daysAgo(Math.min(dateRangeDays, i + 1)),
                      status,
                      rawStatus: status,
                      location: 'Bưu cục phát tuyến',
                      description:
                        status === 'delivered'
                          ? 'Người nhận đã ký nhận hàng thành công'
                          : 'Bưu tá đang trên đường giao hàng',
                      source: 'manual',
                    },
                  ]
                : []),
            ],
            createdAt: daysAgo(Math.min(dateRangeDays, i + 2)),
          },
          mode,
          shipDelta,
          { moduleId, industry }
        );
      }
      deltas.push(shipDelta);
    }

    if (moduleId === 'finance') {
      const finDelta = createDelta('finance_transactions');
      const dbOrders = await db
        .collection('orders')
        .find({ paymentStatus: { $in: ['paid', 'partial'] } })
        .project({ _id: 1, orderCode: 1, customerName: 1, channel: 1, paidAmount: 1, total: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(Math.max(4, scaleDef.counts.orders))
        .toArray();
      const payMethods = ['bank_transfer', 'card', 'cash'] as const;

      const incomeCount = Math.max(3, Math.min(12, dbOrders.length || Math.ceil(scaleDef.counts.orders * 0.6)));
      for (let i = 0; i < incomeCount; i++) {
        const ord = dbOrders[i];
        const txCode = `PT-${year}-${String(i + 1).padStart(4, '0')}`;
        const amount = Number(ord?.paidAmount || ord?.total || randInt(rng, 15, 95) * 100000);
        const txDate = ord?.createdAt ? new Date(ord.createdAt as Date) : daysAgo(i % dateRangeDays);
        await applySeedRecord(
          db,
          'finance_transactions',
          { txCode },
          {
            txCode,
            type: 'income',
            category: ord?.channel === 'pos' ? 'Doanh thu bán lẻ POS' : 'Doanh thu bán hàng',
            amount,
            paymentMethod: pickOne(rng, payMethods),
            referenceCode: String(ord?.orderCode || `ORD-${year}-${String(i + 1).padStart(4, '0')}`),
            counterparty: String(ord?.customerName || VIETNAMESE_CUSTOMERS_POOL[i % VIETNAMESE_CUSTOMERS_POOL.length].name),
            status: 'completed',
            note: `Thu tiền đơn hàng ${ord?.orderCode || `#${i + 1}`}`,
            txDate,
            createdAt: txDate,
          },
          mode,
          finDelta,
          { moduleId, industry }
        );
      }

      const expenseTemplates = [
        { category: 'Thanh toán nhà cung cấp', counterparty: pack.suppliers[0].name, amount: 14500000, ref: `PO-${year}-0001`, note: 'Thanh toán đợt 1 lô hàng nhập kho' },
        { category: 'Chi phí vận chuyển & đóng gói', counterparty: 'Giao Hàng Nhanh (GHN)', amount: 1850000, ref: `SHIP-${year}-W1`, note: 'Đối soát cước vận chuyển tuần' },
        { category: 'Chi phí vận hành & hạ tầng', counterparty: 'Nhà cung cấp Cloud & Hạ tầng', amount: 2400000, ref: `OPS-${year}-M1`, note: 'Chi phí máy chủ, tên miền và bản quyền' },
      ];
      const expenseCount = scale === 'minimal' ? 2 : 3;
      for (let i = 0; i < expenseCount; i++) {
        const exp = expenseTemplates[i];
        const txCode = `PC-${year}-${String(i + 1).padStart(4, '0')}`;
        const txDate = daysAgo(Math.min(dateRangeDays, (i + 1) * 2));
        await applySeedRecord(
          db,
          'finance_transactions',
          { txCode },
          {
            txCode,
            type: 'expense',
            category: exp.category,
            amount: exp.amount,
            paymentMethod: i === 1 ? 'cash' : 'bank_transfer',
            referenceCode: exp.ref,
            counterparty: exp.counterparty,
            status: 'completed',
            note: exp.note,
            txDate,
            createdAt: txDate,
          },
          mode,
          finDelta,
          { moduleId, industry }
        );
      }
      deltas.push(finDelta);
    }

    if (moduleId === 'hr_payroll') {
      const staffDelta = createDelta('staff');
      const targetStaffCount = Math.min(SHOWCASE_STAFF_POOL.length, scaleDef.counts.staff);
      const staffSeed = SHOWCASE_STAFF_POOL.slice(0, targetStaffCount).map((s, idx) => ({
        staffCode: `NV-${String(idx + 1).padStart(3, '0')}`,
        fullName: s.fullName,
        department: s.department,
        position: s.position,
        phone: s.phone,
        email: `staff${String(idx + 1).padStart(2, '0')}@demo.local`,
        baseSalary: s.salary,
        allowance: 1200000 + (idx % 3) * 300000,
        workDays: 24 + (idx % 3),
        joinedAt: `2024-${String((idx % 12) + 1).padStart(2, '0')}-01`,
      }));
      for (const st of staffSeed) {
        await applySeedRecord(
          db,
          'staff',
          { staffCode: st.staffCode },
          {
            ...st,
            workStatus: 'official',
            jobDescription: `Phụ trách vị trí ${st.position} tại bộ phận ${st.department}.`,
            allowances: [{ title: 'Phụ cấp ăn trưa & trách nhiệm', amount: st.allowance }],
            status: 'active',
            note: `Nhân sự mẫu bộ phận ${st.department} phục vụ kiểm thử chấm công & bảng lương.`,
          },
          mode,
          staffDelta,
          { moduleId, industry }
        );
      }
      deltas.push(staffDelta);

      if (mode !== 'dry_run') {
        await batcher.flush('staff');
      }
      const [dbStaff, whMain] = await Promise.all([
        db.collection('staff').find({}).project({ _id: 1, staffCode: 1 }).toArray(),
        db.collection('warehouses').findOne({ isDefault: true }, { projection: { _id: 1, name: 1 } }),
      ]);
      const currentMonth = now.getMonth() + 1;

      const attDelta = createDelta('attendances');
      const payDelta = createDelta('payrolls');

      for (const st of staffSeed) {
        const dbDoc = dbStaff.find((d) => d.staffCode === st.staffCode);
        const staffId = dbDoc?._id ? String(dbDoc._id) : st.staffCode;

        for (let dayOffset = 0; dayOffset < scaleDef.counts.attendanceDays; dayOffset++) {
          const attDate = ymd(daysAgo(dayOffset));
          await applySeedRecord(
            db,
            'attendances',
            { staffCode: st.staffCode, date: attDate },
            {
              staffId,
              staffCode: st.staffCode,
              staffName: st.fullName,
              department: st.department,
              warehouseId: whMain?._id ? String(whMain._id) : '',
              warehouseName: String(whMain?.name || 'Kho Tổng TP.HCM'),
              date: attDate,
              shift: 'full',
              checkIn: dayOffset % 5 === 0 ? '08:35' : '08:25',
              checkOut: '17:32',
              status: dayOffset % 9 === 0 ? 'late' : 'present',
              workUnits: 1,
              note: '',
            },
            mode,
            attDelta,
            { moduleId, industry }
          );
        }

        const bonus = st.staffCode === 'NV-002' ? 1200000 : 500000;
        const netSalary = Math.round((st.baseSalary * st.workDays) / 26) + st.allowance + bonus;
        const payCode = `PAY-${year}${String(currentMonth).padStart(2, '0')}-${st.staffCode.replace('-', '')}`;

        await applySeedRecord(
          db,
          'payrolls',
          { code: payCode },
          {
            code: payCode,
            staffId,
            staffCode: st.staffCode,
            staffName: st.fullName,
            department: st.department,
            position: st.position,
            month: currentMonth,
            year,
            baseSalary: st.baseSalary,
            standardWorkDays: 26,
            actualWorkDays: st.workDays,
            allowancesTotal: st.allowance,
            bonus,
            deduction: 0,
            netSalary,
            status: 'draft',
            paidAt: null,
            financeTxId: '',
            financeTxCode: '',
            note: 'Bảng lương tạm tính tháng hiện tại.',
          },
          mode,
          payDelta,
          { moduleId, industry }
        );
      }
      deltas.push(attDelta, payDelta);
    }

    if (moduleId === 'cms_content') {
      const postDelta = createDelta('posts');
      for (let i = 0; i < scaleDef.counts.posts; i++) {
        const tpl = pack.posts[i % pack.posts.length];
        const part = Math.floor(i / pack.posts.length);
        const suffix = part > 0 ? ` (Phần ${part + 1})` : '';
        const slugSuffix = part > 0 ? `-phan-${part + 1}` : '';
        const slug = { vi: `${tpl.slugVi}${slugSuffix}`, en: `${tpl.slugEn}${slugSuffix}` };
        const explicitPostImages = resolveDemoImagesByKeys(tpl.imageKey, tpl.galleryKeys);
        const postImages =
          explicitPostImages.length > 0
            ? explicitPostImages
            : pickDemoImagesForKeyword(
                `${tpl.category} ${tpl.tags.join(' ')} ${tpl.titleVi}`,
                3,
                i,
                'posts'
              );
        const postAuthor =
          SHOWCASE_STAFF_POOL.find((s) => s.department === 'Nội dung & SEO')?.fullName &&
          i % 2 === 0
            ? SHOWCASE_STAFF_POOL[7].fullName
            : i % 3 === 1
              ? SHOWCASE_STAFF_POOL[11].fullName
              : actorName || 'Quản trị hệ thống';
        const postFormat =
          i === 1 ? 'quote' : postImages.length >= 2 ? 'gallery' : 'standard';
        const postTitleVi = `${tpl.titleVi}${suffix}`;
        const postTitleEn = `${tpl.titleEn}${part > 0 ? ` (Part ${part + 1})` : ''}`;
        await applySeedRecord(
          db,
          'posts',
          { 'slug.vi': slug.vi },
          {
            title: { vi: postTitleVi, en: postTitleEn },
            slug,
            slugIndex: buildSlugIndex(slug),
            excerpt: { vi: tpl.excerptVi, en: tpl.excerptEn },
            body: { vi: tpl.bodyVi, en: tpl.bodyEn },
            category: tpl.category,
            format: postFormat,
            ...(postFormat === 'quote'
              ? {
                  quote: {
                    text: {
                      vi: 'Dữ liệu đồng bộ thời gian thực là nền tảng giúp doanh nghiệp mở rộng đa kênh bền vững.',
                      en: 'Real-time synchronized data is the foundation for scalable omnichannel growth.',
                    },
                    author: brandName,
                  },
                }
              : {}),
            tags: tpl.tags,
            seoTitle: {
              vi: `${postTitleVi} | ${brandName}`,
              en: `${postTitleEn} | ${brandName}`,
            },
            seoDescription: {
              vi: tpl.excerptVi,
              en: tpl.excerptEn,
            },
            seoKeywords: [...tpl.tags, tpl.category.toLowerCase()].slice(0, 6),
            status: 'published',
            editorPreference: 'tiptap',
            views: randInt(rng, 120, 980),
            author: postAuthor,
            gallery: postImages.slice(1),
            media: [],
            thumbnail: postImages[0] ?? pickDemoImageForKeyword(`${tpl.category} ${tpl.tags.join(' ')}`, i, 'posts'),
            linkUrl: '',
            createdAt: daysAgo(Math.min(dateRangeDays, Math.floor((i * dateRangeDays) / Math.max(1, scaleDef.counts.posts)))),
          },
          mode,
          postDelta,
          { moduleId, industry }
        );
      }
      deltas.push(postDelta);

      const { pageDelta, menuDelta } = await seedShowcasePagesAndMenus(
        db,
        mode,
        industry,
        brandName,
        pack,
        scaleDef,
        actorName,
        applySeedRecord,
        batcher.flush
      );
      deltas.push(pageDelta, menuDelta);

      const notifDelta = createDelta('notifications');
      const notifications = [
        {
          title: `Cảnh báo tồn kho thấp tại ${brandName}`,
          message: `Sản phẩm ${pack.products[2]?.vi || 'chủ lực'} chỉ còn 6 đơn vị (ngưỡng cảnh báo: 10).`,
          category: 'inventory',
          severity: 'warning',
          read: false,
          actor: 'Hệ thống',
        },
        {
          title: `Hết hàng: ${pack.products[pack.products.length - 1]?.vi || 'SKU cuối danh mục'}`,
          message: 'Một sản phẩm trong danh mục mẫu đang có tồn kho bằng 0 và đã chuyển sang trạng thái hết hàng.',
          category: 'inventory',
          severity: 'warning',
          read: false,
          actor: 'Hệ thống',
        },
        {
          title: `Đơn hàng B2B mới đang chờ xử lý`,
          message: `Hệ thống ghi nhận đơn hàng dự án ORD-${year}-0001 cần xác nhận lịch giao hàng.`,
          category: 'orders',
          severity: 'info',
          read: false,
          actor: 'Nguyễn Ngọc Linh',
        },
        {
          title: `Đối soát thu chi tuần hiện tại`,
          message: `Các phiếu thu đơn hàng đã hoàn tất được đồng bộ sang sổ quỹ tài chính của ${brandName}.`,
          category: 'finance',
          severity: 'success',
          read: true,
          actor: 'Đỗ Thanh Mai',
        },
        {
          title: `Bộ dữ liệu ngành ${industry} đã sẵn sàng`,
          message: `Seed Studio đã chuẩn bị dữ liệu mẫu (${scale}) cho ${brandName} kèm ảnh CDN tối ưu tốc độ khu vực châu Á.`,
          category: 'system',
          severity: 'success',
          read: false,
          actor: actorName || 'Seed Studio',
        },
      ];
      for (const n of notifications) {
        await applySeedRecord(db, 'notifications', { title: n.title }, n, mode, notifDelta, {
          moduleId,
          industry,
        });
      }
      deltas.push(notifDelta);
    }

    if (moduleId === 'media_seo') {
      const mediaSeoDeltas = await seedMediaAndSeo(
        db,
        mode,
        industry,
        scaleDef,
        actorName,
        applySeedRecord
      );
      deltas.push(...mediaSeoDeltas);
    }

    // In write modes, flush this module's queued records before downstream modules read them.
    // In dry_run, defer all reads into a single parallel flush wave at the end of the loop.
    if (!dryRun) {
      await batcher.flush();
    }

    results.push({
      moduleId,
      collections: deltas,
      inserted: 0,
      updated: 0,
      skipped: 0,
      durationMs: Date.now() - modStart,
    });
  }

  if (dryRun) {
    await batcher.flush();
  }

  for (const r of results) {
    r.inserted = r.collections.reduce((s, d) => s + d.inserted, 0);
    r.updated = r.collections.reduce((s, d) => s + d.updated, 0);
    r.skipped = r.collections.reduce((s, d) => s + d.skipped, 0);
  }

  const totals = {
    inserted: results.reduce((s, r) => s + r.inserted, 0),
    updated: results.reduce((s, r) => s + r.updated, 0),
    skipped: results.reduce((s, r) => s + r.skipped, 0),
  };

  if (!dryRun && (totals.inserted > 0 || totals.updated > 0)) {
    try {
      await db.collection('audit_logs').insertOne({
        actor: actorName || 'Admin',
        module: 'settings',
        action: 'seed_studio_run',
        targetCode: `SEED-${industry.toUpperCase()}-${scale.toUpperCase()}`,
        summary: `Seed Studio (${mode}): +${totals.inserted} inserted, ~${totals.updated} updated, =${totals.skipped} skipped (${resolvedModules.length} modules)`,
        severity: 'info',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    ok: true,
    dryRun,
    mode,
    industry,
    scale,
    seedNumber,
    dateRangeDays,
    resolvedModules,
    results,
    totals,
    ...(generatedDemoAccounts.length > 0 ? { generatedDemoAccounts } : {}),
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
}

export async function purgeSeededData(
  conn: Connection,
  opts: { dryRun: boolean; modules?: SeedModuleId[] },
  actorName: string
): Promise<SeedPurgeReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const allowedModules = SEED_MODULES.filter((m) => {
    if (m.protectedFromPurge) return false;
    if (opts.modules && opts.modules.length > 0) {
      return opts.modules.includes(m.id);
    }
    return true;
  });

  const targetCollections = new Set<string>();
  for (const mod of allowedModules) {
    for (const colName of mod.collections) {
      if (!NEVER_PURGE_COLLECTIONS.has(colName)) {
        targetCollections.add(colName);
      }
    }
  }

  const colList = Array.from(targetCollections);
  const perColResults = await Promise.all(
    colList.map(async (colName) => {
      const col = db.collection(colName);
      const filter = { _seedTag: SEED_TAG };
      if (opts.dryRun) {
        const count = await col.countDocuments(filter);
        return { collection: colName, deleted: count };
      }
      const res = await col.deleteMany(filter);
      return { collection: colName, deleted: res.deletedCount };
    })
  );

  const deletedByCollection: Array<{ collection: string; deleted: number }> = [];
  let totalDeleted = 0;
  for (const item of perColResults) {
    if (item.deleted > 0) {
      deletedByCollection.push(item);
      totalDeleted += item.deleted;
    }
  }

  if (!opts.dryRun && totalDeleted > 0) {
    try {
      await db.collection('audit_logs').insertOne({
        actor: actorName || 'Admin',
        module: 'settings',
        action: 'seed_studio_purge',
        targetCode: 'SEED-PURGE',
        summary: `Purged ${totalDeleted} tagged sample records across ${deletedByCollection.length} collections (core & real data untouched)`,
        severity: 'warning',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    ok: true,
    dryRun: opts.dryRun,
    mode: 'tagged',
    deletedByCollection,
    totalDeleted,
    totalTaggedDeleted: totalDeleted,
    totalUntaggedDeleted: 0,
    protectedCollections: [...PROTECTED_CORE_COLLECTIONS],
    executedAt: new Date().toISOString(),
  };
}

/**
 * Permanently wipes ALL documents (both tagged sample records AND untagged legacy/manual records)
 * strictly inside non-protected business collections.
 * NEVER touches `NEVER_PURGE_COLLECTIONS` (accounts, companies, system_configs, languages,
 * roles, provider_configs, revoked_sessions, audit_logs) or `protectedFromPurge` modules.
 */
export async function wipeAllBusinessData(
  conn: Connection,
  opts: { dryRun: boolean; modules?: SeedModuleId[] },
  actorName: string
): Promise<SeedPurgeReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const allowedModules = SEED_MODULES.filter((m) => {
    if (m.protectedFromPurge) return false;
    if (opts.modules && opts.modules.length > 0) {
      return opts.modules.includes(m.id);
    }
    return true;
  });

  const targetCollections = new Set<string>();
  for (const mod of allowedModules) {
    for (const colName of mod.collections) {
      if (!NEVER_PURGE_COLLECTIONS.has(colName)) {
        targetCollections.add(colName);
      }
    }
  }

  const colList = Array.from(targetCollections);
  const perColResults = await Promise.all(
    colList.map(async (colName) => {
      const col = db.collection(colName);
      const [totalCount, taggedCount] = await Promise.all([
        col.countDocuments({}),
        col.countDocuments({ _seedTag: SEED_TAG }),
      ]);
      const untaggedCount = Math.max(0, totalCount - taggedCount);
      if (opts.dryRun || totalCount === 0) {
        return { collection: colName, deleted: totalCount, taggedCount, untaggedCount };
      }
      const res = await col.deleteMany({});
      return { collection: colName, deleted: res.deletedCount, taggedCount, untaggedCount };
    })
  );

  const deletedByCollection: Array<{
    collection: string;
    deleted: number;
    taggedCount: number;
    untaggedCount: number;
  }> = [];
  let totalDeleted = 0;
  let totalTaggedDeleted = 0;
  let totalUntaggedDeleted = 0;
  for (const item of perColResults) {
    if (item.deleted > 0) {
      deletedByCollection.push(item);
      totalDeleted += item.deleted;
      totalTaggedDeleted += item.taggedCount;
      totalUntaggedDeleted += item.untaggedCount;
    }
  }

  if (!opts.dryRun && totalDeleted > 0) {
    try {
      await db.collection('audit_logs').insertOne({
        actor: actorName || 'Admin',
        module: 'settings',
        action: 'seed_studio_wipe_all',
        targetCode: 'SEED-WIPE-ALL',
        summary: `Wiped ${totalDeleted} total records (${totalTaggedDeleted} tagged, ${totalUntaggedDeleted} untagged) across ${deletedByCollection.length} collections (core tables untouched)`,
        severity: 'critical',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    ok: true,
    dryRun: opts.dryRun,
    mode: 'all',
    deletedByCollection,
    totalDeleted,
    totalTaggedDeleted,
    totalUntaggedDeleted,
    protectedCollections: [...PROTECTED_CORE_COLLECTIONS],
    executedAt: new Date().toISOString(),
  };
}

/**
 * Safely reseeds ONLY the targeted non-protected modules:
 * 1) Purges strictly `_seedTag: 'tm-admin-seed'` docs belonging to `targetModules`
 *    (never touches real untagged data or NEVER_PURGE_COLLECTIONS).
 * 2) Rebuilds the targeted modules with `upsert_missing` (and optionally auto-ensures
 *    missing upstream dependencies without deleting them).
 */
async function countUntaggedInTargetModules(
  conn: Connection,
  targetModules: readonly SeedModuleId[]
): Promise<{
  untaggedByCollection: Array<{ collection: string; count: number }>;
  totalUntaggedSkipped: number;
}> {
  const db = conn.db;
  if (!db) {
    return { untaggedByCollection: [], totalUntaggedSkipped: 0 };
  }

  const targetCollections = new Set<string>();
  for (const mod of SEED_MODULES) {
    if (mod.protectedFromPurge) continue;
    if (!targetModules.includes(mod.id)) continue;
    for (const colName of mod.collections) {
      if (!NEVER_PURGE_COLLECTIONS.has(colName)) {
        targetCollections.add(colName);
      }
    }
  }

  const entries = await Promise.all(
    Array.from(targetCollections).map(async (colName) => {
      const col = db.collection(colName);
      const [totalCount, taggedCount] = await Promise.all([
        col.countDocuments({}),
        col.countDocuments({ _seedTag: SEED_TAG }),
      ]);
      const count = Math.max(0, totalCount - taggedCount);
      return { collection: colName, count };
    })
  );

  const untaggedByCollection = entries.filter((item) => item.count > 0);
  const totalUntaggedSkipped = untaggedByCollection.reduce((sum, item) => sum + item.count, 0);
  return { untaggedByCollection, totalUntaggedSkipped };
}

export async function reseedSeededData(
  conn: Connection,
  rawOptions: Omit<SeedRunOptions, 'mode'>,
  actorName: string,
  dryRun = false
): Promise<SeedReseedReport> {
  const startedAt = Date.now();
  const targetModules: SeedModuleId[] =
    rawOptions.modules.length > 0 ? rawOptions.modules : [...DEFAULT_SELECTED_MODULE_IDS];

  let purgeReport: SeedPurgeReport;
  let runReport: SeedRunReport;
  let untaggedInfo: {
    untaggedByCollection: Array<{ collection: string; count: number }>;
    totalUntaggedSkipped: number;
  };

  const refreshCoreCompany = targetModules.includes('core_system');

  if (dryRun) {
    // Preview mode makes zero DB writes, so count tagged deletions, untagged rows, and compute dry-run plan concurrently.
    [purgeReport, runReport, untaggedInfo] = await Promise.all([
      purgeSeededData(
        conn,
        {
          dryRun: true,
          modules: targetModules,
        },
        actorName
      ),
      runCustomSeed(
        conn,
        {
          ...rawOptions,
          modules: targetModules,
          mode: 'dry_run',
          refreshCoreCompany,
        },
        actorName
      ),
      countUntaggedInTargetModules(conn, targetModules),
    ]);
  } else {
    untaggedInfo = await countUntaggedInTargetModules(conn, targetModules);
    purgeReport = await purgeSeededData(
      conn,
      {
        dryRun: false,
        modules: targetModules,
      },
      actorName
    );
    runReport = await runCustomSeed(
      conn,
      {
        ...rawOptions,
        modules: targetModules,
        mode: 'upsert_missing',
        refreshCoreCompany,
      },
      actorName
    );
  }

  return {
    ok: true,
    dryRun,
    targetModules,
    purgeReport,
    runReport,
    untaggedByCollection: untaggedInfo.untaggedByCollection,
    totalUntaggedSkipped: untaggedInfo.totalUntaggedSkipped,
    executedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
}
