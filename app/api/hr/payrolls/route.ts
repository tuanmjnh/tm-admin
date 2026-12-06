import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAttendanceModel } from '@/server/models/Attendance';
import {
  computeNetSalary,
  getPayrollModel,
  serializePayroll,
  type PayrollDoc,
} from '@/server/models/Payroll';
import { getStaffModel } from '@/server/models/Staff';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { generatePayrollSchema } from '@/server/validation/schemas';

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
    const Payroll = getPayrollModel(conn);
    const { searchParams } = new URL(req.url);
    const month = Number(searchParams.get('month'));
    const year = Number(searchParams.get('year'));
    const status = searchParams.get('status')?.trim();

    const query: Record<string, unknown> = {};
    if (Number.isInteger(month) && month >= 1 && month <= 12) query.month = month;
    if (Number.isInteger(year) && year >= 2020) query.year = year;
    if (status && status !== 'all') query.status = status;

    const docs = await Payroll.find(query).sort({ year: -1, month: -1, staffName: 1 }).limit(500).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializePayroll(d as unknown as PayrollDoc & { _id: { toString: () => string } })
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'hr.payrolls.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load payroll records' }, { status: 500, headers });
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

  const parsed = generatePayrollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payroll generation payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Staff = getStaffModel(conn);
    const Attendance = getAttendanceModel(conn);
    const Payroll = getPayrollModel(conn);

    const { month, year, standardWorkDays } = parsed.data;
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;

    const [staffList, attendances, existingPayrolls] = await Promise.all([
      Staff.find({ status: { $ne: 'inactive' } }).lean(),
      Attendance.find({ date: { $regex: `^${monthPrefix}` } }).lean(),
      Payroll.find({ month, year }).lean(),
    ]);

    const attendanceByStaff = new Map<string, number>();
    for (const att of attendances) {
      attendanceByStaff.set(
        att.staffId,
        (attendanceByStaff.get(att.staffId) ?? 0) + (Number(att.workUnits) || 0)
      );
    }

    const existingMap = new Map(existingPayrolls.map((p) => [p.staffId, p]));

    let createdCount = 0;
    let updatedCount = 0;

    for (const s of staffList) {
      const staffId = String(s._id);
      const existing = existingMap.get(staffId);
      // Do not overwrite locked or paid payroll slips
      if (existing && existing.status !== 'draft') {
        continue;
      }

      const allowancesTotal =
        Array.isArray(s.allowances) && s.allowances.length > 0
          ? s.allowances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
          : (Number(s.allowance) || 0);

      const hasAttendanceLogs = attendanceByStaff.has(staffId);
      const actualWorkDays = hasAttendanceLogs
        ? Number((attendanceByStaff.get(staffId) ?? 0).toFixed(2))
        : (Number(s.workDays) || standardWorkDays);

      const bonus = existing?.bonus ?? 0;
      const deduction = existing?.deduction ?? 0;
      const netSalary = computeNetSalary({
        baseSalary: Number(s.baseSalary) || 0,
        standardWorkDays,
        actualWorkDays,
        allowancesTotal,
        bonus,
        deduction,
      });

      if (existing) {
        await Payroll.findByIdAndUpdate(existing._id, {
          $set: {
            staffCode: s.staffCode,
            staffName: s.fullName,
            department: s.department,
            position: s.position,
            baseSalary: Number(s.baseSalary) || 0,
            standardWorkDays,
            actualWorkDays,
            allowancesTotal,
            netSalary,
          },
        });
        updatedCount++;
      } else {
        const cleanCode = (s.staffCode || staffId.slice(-4)).replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const code = `BL-${year}${String(month).padStart(2, '0')}-${cleanCode}`;
        await Payroll.create({
          code,
          staffId,
          staffCode: s.staffCode,
          staffName: s.fullName,
          department: s.department,
          position: s.position,
          month,
          year,
          baseSalary: Number(s.baseSalary) || 0,
          standardWorkDays,
          actualWorkDays,
          allowancesTotal,
          bonus: 0,
          deduction: 0,
          netSalary,
          status: 'draft',
          paidAt: null,
          financeTxId: '',
          financeTxCode: '',
          note: '',
        });
        createdCount++;
      }
    }

    const finalDocs = await Payroll.find({ month, year }).sort({ staffName: 1 }).lean();

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'finance',
      action: 'Tạo bảng lương',
      summary: `Kỳ ${month}/${year} (${createdCount} mới, ${updatedCount} cập nhật)`,
      targetCode: `${year}-${String(month).padStart(2, '0')}`,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        createdCount,
        updatedCount,
        items: finalDocs.map((d) =>
          serializePayroll(d as unknown as PayrollDoc & { _id: { toString: () => string } })
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'hr.payrolls.generate_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to generate monthly payroll' }, { status: 500, headers });
  }
}
