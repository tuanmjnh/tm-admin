import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  defaultWorkUnitsForStatus,
  getAttendanceModel,
  serializeAttendance,
  type AttendanceDoc,
} from '@/server/models/Attendance';
import { getStaffModel } from '@/server/models/Staff';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { upsertAttendanceSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers });
  }

  try {
    const Attendance = getAttendanceModel(conn);
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date')?.trim();
    const month = Number(searchParams.get('month'));
    const year = Number(searchParams.get('year'));
    const staffId = searchParams.get('staffId')?.trim();

    const query: Record<string, unknown> = {};
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      query.date = date;
    } else if (Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 2020) {
      const prefix = `${year}-${String(month).padStart(2, '0')}-`;
      query.date = { $regex: `^${prefix}` };
    }
    if (staffId) {
      query.staffId = staffId;
    }

    const docs = await Attendance.find(query).sort({ date: -1, staffName: 1 }).limit(1000).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeAttendance(d as unknown as AttendanceDoc & { _id: { toString: () => string } })
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'hr.attendances.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load attendance records' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = upsertAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attendance payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  if (!Types.ObjectId.isValid(parsed.data.staffId)) {
    return NextResponse.json({ error: 'Invalid staffId' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Staff = getStaffModel(conn);
    const staff = await Staff.findById(parsed.data.staffId).lean();
    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404, headers });
    }

    const Attendance = getAttendanceModel(conn);
    const workUnits =
      parsed.data.workUnits !== undefined
        ? parsed.data.workUnits
        : defaultWorkUnitsForStatus(parsed.data.status, parsed.data.shift);

    const saved = await Attendance.findOneAndUpdate(
      {
        staffId: parsed.data.staffId,
        date: parsed.data.date,
        shift: parsed.data.shift,
      },
      {
        $set: {
          staffCode: staff.staffCode,
          staffName: staff.fullName,
          department: staff.department,
          warehouseId: parsed.data.warehouseId,
          warehouseName: parsed.data.warehouseName,
          checkIn: parsed.data.checkIn,
          checkOut: parsed.data.checkOut,
          status: parsed.data.status,
          workUnits,
          note: parsed.data.note,
        },
      },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'staff',
      action: 'Chấm công',
      summary: `${saved?.staffCode || parsed.data.staffId} (${parsed.data.date})`,
      targetCode: saved?.staffCode || parsed.data.staffId,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeAttendance(
          saved as unknown as AttendanceDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'hr.attendances.upsert_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to save attendance record' }, { status: 500, headers });
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id')?.trim() || '';
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid attendance ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Attendance = getAttendanceModel(conn);
    const deleted = await Attendance.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Attendance record not found' }, { status: 404, headers });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'staff',
      action: 'Xóa chấm công',
      summary: `${deleted.staffCode ?? id} (${deleted.date ?? ''})`,
      targetCode: deleted.staffCode ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'hr.attendances.delete_failed', requestId, {
      attendanceId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete attendance record' }, { status: 500, headers });
  }
}
