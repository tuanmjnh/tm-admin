import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getRoleModel,
  loadSystemRouteLookup,
  serializeRole,
  type RoleDoc,
} from '@/server/models/Role';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { invalidateRbacCache } from '@/server/policies/permissions';
import { createRoleSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { headers: baseHeaders });
  }

  try {
    const Role = getRoleModel(conn);
    const [docs, routeLookup] = await Promise.all([
      Role.find({ isDeleted: { $ne: true } })
        .sort({ isSystem: -1, createdAt: 1 })
        .lean(),
      loadSystemRouteLookup(conn),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeRole(
            d as unknown as RoleDoc & { _id: { toString: () => string } },
            routeLookup
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'roles.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load roles' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const normalizedCode = parsed.data.code
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (normalizedCode.length < 2) {
    return NextResponse.json(
      { error: 'Role code must contain at least 2 alphanumeric characters' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (normalizedCode === 'root') {
    return NextResponse.json(
      { error: 'Reserved role code cannot be created manually' },
      { status: 403, headers: baseHeaders }
    );
  }

  const sanitizedPermissions = parsed.data.permissions
    ? Object.fromEntries(
        Object.entries(parsed.data.permissions).map(([mod, actions]) => [
          mod,
          actions.filter((act) => act !== 'delete'),
        ])
      )
    : undefined;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Role = getRoleModel(conn);
    const created = await Role.create({
      ...parsed.data,
      ...(sanitizedPermissions ? { permissions: sanitizedPermissions } : {}),
      code: normalizedCode,
      isSystem: false,
    });
    invalidateRbacCache();
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'Tạo vai trò RBAC',
      summary: `${created.code} · ${created.name}`,
      targetCode: created.code,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeRole(
          created as unknown as RoleDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Role code already exists' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'roles.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create role' },
      { status: 500, headers: baseHeaders }
    );
  }
}
