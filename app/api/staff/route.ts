import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getStaffModel, type StaffDoc } from '@/server/models/Staff';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createStaffSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeStaff(doc: StaffDoc & { _id: { toString: () => string } }) {
  const allowances = Array.isArray(doc.allowances) ? doc.allowances : [];
  const computedAllowance =
    allowances.length > 0
      ? allowances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
      : (doc.allowance ?? 0);
  return {
    id: doc._id.toString(),
    staffCode: doc.staffCode,
    fullName: doc.fullName,
    department: doc.department,
    position: doc.position,
    phone: doc.phone ?? '',
    email: doc.email ?? '',
    hubUserId: doc.hubUserId ?? '',
    workStatus: doc.workStatus ?? 'official',
    jobDescription: doc.jobDescription ?? '',
    baseSalary: doc.baseSalary ?? 0,
    allowance: computedAllowance,
    allowances,
    workDays: doc.workDays ?? 26,
    status: doc.status,
    joinedAt: doc.joinedAt ?? '',
    note: doc.note ?? '',
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      fullName: 'fullName',
      staffCode: 'staffCode',
      baseSalary: 'baseSalary',
      department: 'department',
      status: 'status',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['active', 'on_leave', 'inactive'])
    );
    const workStatus = pickAllowedParam(
      searchParams,
      'workStatus',
      new Set(['probation', 'official', 'resigned'])
    );
    const department = pickTrimmedParam(searchParams, 'department', 64);
    if (status) filter.status = status;
    if (workStatus) filter.workStatus = workStatus;
    if (department) filter.department = department;
    applySearchFilter(filter, query.q, [
      'staffCode',
      'fullName',
      'department',
      'position',
      'phone',
      'email',
    ]);

    const Staff = getStaffModel(conn);
    const [docs, total] = await Promise.all([
      Staff.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Staff.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeStaff(d as unknown as StaffDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'staff.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load staff records' },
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

  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid staff payload' },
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
    const Staff = getStaffModel(conn);
    const staffCode = `NV-${String(Math.floor(100 + Math.random() * 900))}`;
    const today = new Date();
    const fallbackJoin = `${String(today.getDate()).padStart(2, '0')}/${String(
      today.getMonth() + 1
    ).padStart(2, '0')}/${today.getFullYear()}`;

    const allowanceSum =
      parsed.data.allowances && parsed.data.allowances.length > 0
        ? parsed.data.allowances.reduce((sum, item) => sum + item.amount, 0)
        : parsed.data.allowance;

    const created = await Staff.create({
      staffCode,
      ...parsed.data,
      allowance: allowanceSum,
      joinedAt: parsed.data.joinedAt || fallbackJoin,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'staff',
      action: 'Tạo nhân sự',
      summary: `${created.staffCode} · ${created.fullName}`,
      targetCode: created.staffCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeStaff(
          created.toObject() as unknown as StaffDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate staff code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'staff.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create staff record' },
      { status: 500, headers: baseHeaders }
    );
  }
}
