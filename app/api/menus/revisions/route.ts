import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId, Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMenuItemModel,
  normalizeMenuLocation,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
import {
  getMenuRevisionModel,
  serializeMenuRevision,
  type MenuRevisionDoc,
  type MenuRevisionItemSnapshot,
} from '@/server/models/MenuRevision';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const revisionActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('snapshot'),
    menuId: z.string().trim().max(64).nullable().optional(),
    location: z.enum(['header', 'footer', 'quick']).optional(),
    label: z.string().trim().max(120).optional(),
  }),
  z.object({
    action: z.literal('restore'),
    revisionId: z.string().trim().min(1).max(64),
  }),
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { headers: baseHeaders });
  }

  try {
    const rawMenuId = req.nextUrl.searchParams.get('menuId')?.trim() || '';
    const rawLocation = req.nextUrl.searchParams.get('location')?.trim() || '';
    const filter: Record<string, unknown> = {};
    if (rawMenuId && isValidObjectId(rawMenuId)) {
      filter.menuId = rawMenuId;
    } else if (rawLocation === 'header' || rawLocation === 'footer' || rawLocation === 'quick') {
      filter.location = rawLocation;
    }

    const MenuRevision = getMenuRevisionModel(conn);
    const docs = (await MenuRevision.find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()) as unknown as Array<MenuRevisionDoc & { _id: { toString: () => string } }>;

    return NextResponse.json(
      { connected: true, items: docs.map(serializeMenuRevision) },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'menus.revisions.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load menu revisions' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = revisionActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid menu revision payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const MenuItem = getMenuItemModel(conn);
    const MenuRevision = getMenuRevisionModel(conn);

    if (parsed.data.action === 'snapshot') {
      const scopedMenuId =
        parsed.data.menuId && isValidObjectId(parsed.data.menuId) ? parsed.data.menuId : null;
      let resolvedLocation = normalizeMenuLocation(parsed.data.location);

      if (scopedMenuId && conn.db) {
        const groupDoc = await conn.db
          .collection('menus')
          .findOne({ _id: new Types.ObjectId(scopedMenuId) });
        if (groupDoc && typeof groupDoc.position === 'string') {
          resolvedLocation = normalizeMenuLocation(groupDoc.position);
        }
      }

      const queryFilter = scopedMenuId
        ? { $or: [{ menuId: scopedMenuId }, { menu: scopedMenuId }] }
        : { location: resolvedLocation, menuId: null, menu: null };

      const currentDocs = await MenuItem.find(queryFilter)
        .sort({ sortOrder: 1, createdAt: 1 })
        .lean();

      const serialized = currentDocs.map((doc) =>
        serializeMenuItem(doc as unknown as MenuItemDoc & { _id: { toString: () => string } })
      );

      const snapshotItems: MenuRevisionItemSnapshot[] = serialized.map((item) => ({
        legacyId: item.id,
        menuId: scopedMenuId ?? item.menuId ?? null,
        location: resolvedLocation,
        label: item.label,
        href: item.href,
        linkType: item.linkType,
        parentLegacyId: item.parentId,
        sortOrder: item.sortOrder,
        openInNewTab: item.openInNewTab,
        active: item.active,
      }));

      const defaultLabel = `Snapshot ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
      const created = await MenuRevision.create({
        menuId: scopedMenuId,
        location: resolvedLocation,
        label: parsed.data.label?.trim() || defaultLabel,
        itemCount: snapshotItems.length,
        items: snapshotItems,
        createdBy: auth.user.displayName || auth.user.email,
      });

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'menus',
        action: 'Lưu phiên bản menu',
        summary: `${created.label} (${snapshotItems.length} mục)`,
        targetCode: created._id.toString(),
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          revision: serializeMenuRevision(
            created.toObject() as unknown as MenuRevisionDoc & { _id: { toString: () => string } }
          ),
        },
        { status: 201, headers: baseHeaders }
      );
    }

    // action === 'restore'
    if (!isValidObjectId(parsed.data.revisionId)) {
      return NextResponse.json({ error: 'Invalid revision ID' }, { status: 400, headers: baseHeaders });
    }

    const revDoc = (await MenuRevision.findById(parsed.data.revisionId).lean()) as
      | (MenuRevisionDoc & { _id: { toString: () => string } })
      | null;
    if (!revDoc) {
      return NextResponse.json({ error: 'Menu revision not found' }, { status: 404, headers: baseHeaders });
    }

    const scopedMenuId = revDoc.menuId ?? null;
    const resolvedLocation = normalizeMenuLocation(revDoc.location);
    const deleteFilter = scopedMenuId
      ? { $or: [{ menuId: scopedMenuId }, { menu: scopedMenuId }] }
      : { location: resolvedLocation, menuId: null, menu: null };

    // Auto-backup current state before overwriting
    const existingDocs = await MenuItem.find(deleteFilter).sort({ sortOrder: 1, createdAt: 1 }).lean();
    if (existingDocs.length > 0) {
      const existingSerialized = existingDocs.map((doc) =>
        serializeMenuItem(doc as unknown as MenuItemDoc & { _id: { toString: () => string } })
      );
      await MenuRevision.create({
        menuId: scopedMenuId,
        location: resolvedLocation,
        label: `Auto-backup before restore (${revDoc.label})`,
        itemCount: existingSerialized.length,
        items: existingSerialized.map((item) => ({
          legacyId: item.id,
          menuId: scopedMenuId ?? item.menuId ?? null,
          location: resolvedLocation,
          label: item.label,
          href: item.href,
          linkType: item.linkType,
          parentLegacyId: item.parentId,
          sortOrder: item.sortOrder,
          openInNewTab: item.openInNewTab,
          active: item.active,
        })),
        createdBy: auth.user.displayName || auth.user.email,
      });
    }

    await MenuItem.deleteMany(deleteFilter);

    // Pre-allocate ObjectIds to preserve parentId hierarchy cleanly
    const idMap = new Map<string, Types.ObjectId>();
    for (const snap of revDoc.items) {
      idMap.set(snap.legacyId, new Types.ObjectId());
    }

    const docsToInsert = revDoc.items.map((snap) => ({
      _id: idMap.get(snap.legacyId) ?? new Types.ObjectId(),
      menuId: scopedMenuId,
      menu: scopedMenuId,
      location: resolvedLocation,
      label: snap.label ?? {},
      href: snap.href ?? {},
      linkType: snap.linkType ?? 'internal',
      parentId: snap.parentLegacyId && idMap.has(snap.parentLegacyId)
        ? idMap.get(snap.parentLegacyId)!.toString()
        : null,
      sortOrder: Number(snap.sortOrder ?? 0) || 0,
      openInNewTab: Boolean(snap.openInNewTab),
      active: typeof snap.active === 'boolean' ? snap.active : true,
    }));

    if (docsToInsert.length > 0) {
      await MenuItem.insertMany(docsToInsert);
    }

    // Return fresh full menu items list so UI syncs cleanly
    const [freshDocs, rawMenus] = await Promise.all([
      MenuItem.find({}).sort({ location: 1, sortOrder: 1, sort: 1, createdAt: 1 }).lean(),
      conn.db
        ? conn.db.collection('menus').find({ isDeleted: { $ne: true } }).sort({ sort: 1 }).toArray()
        : Promise.resolve([]),
    ]);
    const menuPositionById = new Map<string, string>();
    for (const m of rawMenus) {
      menuPositionById.set(m._id.toString(), typeof m.position === 'string' ? m.position : 'header');
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Khôi phục phiên bản menu',
      summary: `${revDoc.label} (${docsToInsert.length} mục)`,
      targetCode: revDoc._id.toString(),
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        restoredCount: docsToInsert.length,
        items: freshDocs.map((d) =>
          serializeMenuItem(
            d as unknown as MenuItemDoc & { _id: { toString: () => string } },
            menuPositionById
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'menus.revisions.action_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to process menu revision action' },
      { status: 500, headers: baseHeaders }
    );
  }
}
