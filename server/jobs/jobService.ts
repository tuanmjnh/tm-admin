import crypto from 'node:crypto';
import type { Connection } from 'mongoose';
import { hasModuleAction } from '@/lib/adminRbac';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { emitRealtimeEvent } from '@/server/events/realtimeBus';
import { getAuditLogModel } from '@/server/models/AuditLog';
import {
  getBackgroundJobModel,
  type BackgroundJobDoc,
  type BackgroundJobTrigger,
  type BackgroundJobType,
} from '@/server/models/BackgroundJob';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { logServerEvent } from '@/server/observability/logger';
import type { PermissionMatrix } from '@/server/policies/permissions';
import {
  ServiceError,
  formatShortDate,
  resolveActorLabel,
  type ServiceActor,
} from '@/server/services/errors';
import { pushAdminNotification } from '@/server/services/notificationService';
import { buildWorkspaceSnapshotPayload } from '@/server/services/snapshotService';

const EXPORT_BATCH_SIZE = 200;
const MAX_EXPORT_ROWS = 25_000;
const MAX_JOB_CONTENT_BYTES = 10 * 1024 * 1024; // 10 MB safety bound inside MongoDB document

export interface BackgroundJobSummary {
  id: string;
  jobCode: string;
  type: BackgroundJobType;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  processedRows: number;
  totalRows: number;
  filters: Record<string, unknown>;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  summary: string;
  error: string;
  trigger: BackgroundJobTrigger;
  createdById: string;
  createdByName: string;
  downloadUrl: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string | null;
  expiresAt: string | null;
}

export function serializeBackgroundJob(
  doc: Omit<BackgroundJobDoc, 'content'> & { _id: { toString: () => string } }
): BackgroundJobSummary {
  const id = doc._id.toString();
  return {
    id,
    jobCode: doc.jobCode,
    type: doc.type,
    status: doc.status,
    progress: Math.min(100, Math.max(0, Number(doc.progress) || 0)),
    processedRows: Number(doc.processedRows) || 0,
    totalRows: Number(doc.totalRows) || 0,
    filters: (doc.filters ?? {}) as Record<string, unknown>,
    fileName: doc.fileName ?? '',
    mimeType: doc.mimeType ?? 'text/csv; charset=utf-8',
    byteSize: Number(doc.byteSize) || 0,
    sha256: doc.sha256 ?? '',
    summary: doc.summary ?? '',
    error: doc.error ?? '',
    trigger: doc.trigger ?? 'manual',
    createdById: doc.createdById ?? '',
    createdByName: doc.createdByName ?? 'Hệ thống',
    downloadUrl: doc.status === 'completed' ? `/api/system/jobs/${id}/download` : null,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : null,
  };
}

export function canUserAccessJobType(
  user: { role: string },
  type: BackgroundJobType,
  permissions: PermissionMatrix
): boolean {
  if (user.role === 'customer' || user.role === 'supplier') {
    return false;
  }
  if (type === 'snapshot_backup') {
    return user.role === 'root';
  }
  if (user.role === 'root' || user.role === 'admin') {
    return true;
  }
  if (type === 'export_orders') {
    return hasModuleAction(permissions, 'orders', 'view', false);
  }
  if (type === 'export_finance') {
    return hasModuleAction(permissions, 'finance', 'view', false);
  }
  return (
    hasModuleAction(permissions, 'inventory', 'view', false) ||
    hasModuleAction(permissions, 'products', 'view', false)
  );
}

/**
 * Escapes a single CSV cell per RFC-4180 while mitigating spreadsheet formula injection
 * (`=`, `+`, `-`, `@`, tab, CR prefixes in string cells).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (value instanceof Date) {
    return escapeCsvCell(value.toISOString());
  }

  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function buildDateRangeFilter(
  field: string,
  filters: Record<string, unknown>
): Record<string, unknown> {
  const range: Record<string, Date> = {};
  if (typeof filters.dateFrom === 'string' && filters.dateFrom) {
    const d = new Date(filters.dateFrom);
    if (!Number.isNaN(d.getTime())) range.$gte = d;
  }
  if (typeof filters.dateTo === 'string' && filters.dateTo) {
    const d = new Date(filters.dateTo);
    if (!Number.isNaN(d.getTime())) range.$lte = d;
  }
  return Object.keys(range).length > 0 ? { [field]: range } : {};
}

function emitJobProgress(job: BackgroundJobSummary): void {
  emitRealtimeEvent({
    type: 'job.progress',
    payload: {
      id: job.id,
      jobCode: job.jobCode,
      type: job.type,
      status: job.status,
      progress: job.progress,
      processedRows: job.processedRows,
      totalRows: job.totalRows,
      fileName: job.fileName,
      byteSize: job.byteSize,
      error: job.error,
    },
  });
}

async function updateAndEmitProgress(
  conn: Connection,
  jobId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const BackgroundJob = getBackgroundJobModel(conn);
  const updated = await BackgroundJob.findByIdAndUpdate(
    jobId,
    { $set: patch },
    { new: true }
  )
    .select('-content')
    .lean();
  if (updated) {
    emitJobProgress(
      serializeBackgroundJob(
        updated as unknown as Omit<BackgroundJobDoc, 'content'> & {
          _id: { toString: () => string };
        }
      )
    );
  }
}

async function generateExportContent(
  conn: Connection,
  job: BackgroundJobDoc & { _id: { toString: () => string } },
  onProgress: (processedRows: number, totalRows: number) => Promise<void>
): Promise<{
  content: string;
  fileName: string;
  mimeType: string;
  processedRows: number;
  totalRows: number;
  summary: string;
}> {
  const dateTag = new Date().toISOString().slice(0, 10);
  const filters = (job.filters ?? {}) as Record<string, unknown>;
  const jobId = job._id.toString();

  if (job.type === 'snapshot_backup') {
    const snapshot = await buildWorkspaceSnapshotPayload(
      conn,
      job.createdByName || 'scheduler',
      async (doneCols, totalCols, docsSoFar) => {
        await onProgress(doneCols, totalCols);
        void docsSoFar;
      }
    );
    const content = JSON.stringify(snapshot);
    return {
      content,
      fileName: `tm-snapshot-${dateTag}-${job.jobCode.toLowerCase()}.json`,
      mimeType: 'application/json; charset=utf-8',
      processedRows: snapshot.totalDocuments,
      totalRows: snapshot.totalDocuments,
      summary: `Snapshot ${Object.keys(snapshot.counts).length} collections (${snapshot.totalDocuments} docs)`,
    };
  }

  if (job.type === 'export_orders') {
    const Order = getOrderModel(conn);
    const query: Record<string, unknown> = {
      ...buildDateRangeFilter('createdAt', filters),
    };
    if (typeof filters.status === 'string' && filters.status) query.status = filters.status;
    if (typeof filters.channel === 'string' && filters.channel) query.channel = filters.channel;

    const total = Math.min(MAX_EXPORT_ROWS, await Order.countDocuments(query));
    const headers = [
      'Mã đơn',
      'Khách hàng',
      'SĐT',
      'Email',
      'Kênh bán',
      'Trạng thái đơn',
      'Thanh toán',
      'Tạm tính (VND)',
      'Giảm giá (VND)',
      'Tổng tiền (VND)',
      'Đã thu (VND)',
      'Ghi chú',
      'Ngày tạo',
    ];
    const rows: unknown[][] = [];

    for (let skip = 0; skip < total; skip += EXPORT_BATCH_SIZE) {
      const batch = await Order.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(EXPORT_BATCH_SIZE)
        .lean();
      if (batch.length === 0) break;
      for (const doc of batch) {
        const paid =
          typeof doc.paidAmount === 'number'
            ? doc.paidAmount
            : doc.paymentStatus === 'paid'
              ? (doc.total ?? 0)
              : 0;
        rows.push([
          doc.orderCode,
          doc.customerName,
          doc.customerPhone ?? '',
          doc.customerEmail ?? '',
          doc.channel,
          doc.status,
          doc.paymentStatus,
          doc.subtotal ?? 0,
          doc.discount ?? 0,
          doc.total ?? 0,
          paid,
          doc.note ?? '',
          formatShortDate(doc.createdAt),
        ]);
      }
      await onProgress(rows.length, total);
    }

    return {
      content: formatCsvDocument(headers, rows),
      fileName: `orders-export-${dateTag}-${job.jobCode.toLowerCase()}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      processedRows: rows.length,
      totalRows: total,
      summary: `Xuất ${rows.length} đơn hàng (${jobId.slice(-6)})`,
    };
  }

  if (job.type === 'export_finance') {
    const FinanceTx = getFinanceTransactionModel(conn);
    const query: Record<string, unknown> = {
      ...buildDateRangeFilter('txDate', filters),
    };
    if (typeof filters.txType === 'string' && filters.txType) query.type = filters.txType;
    if (typeof filters.status === 'string' && filters.status) query.status = filters.status;

    const total = Math.min(MAX_EXPORT_ROWS, await FinanceTx.countDocuments(query));
    const headers = [
      'Mã chứng từ',
      'Loại',
      'Danh mục',
      'Số tiền (VND)',
      'Phương thức',
      'Mã tham chiếu',
      'Đối tác',
      'Trạng thái',
      'Ghi chú',
      'Ngày chứng từ',
    ];
    const rows: unknown[][] = [];

    for (let skip = 0; skip < total; skip += EXPORT_BATCH_SIZE) {
      const batch = await FinanceTx.find(query)
        .sort({ txDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(EXPORT_BATCH_SIZE)
        .lean();
      if (batch.length === 0) break;
      for (const doc of batch) {
        rows.push([
          doc.txCode,
          doc.type,
          doc.category,
          doc.amount ?? 0,
          doc.paymentMethod,
          doc.referenceCode ?? '',
          doc.counterparty ?? '',
          doc.status,
          doc.note ?? '',
          formatShortDate(doc.txDate ?? doc.createdAt),
        ]);
      }
      await onProgress(rows.length, total);
    }

    return {
      content: formatCsvDocument(headers, rows),
      fileName: `finance-export-${dateTag}-${job.jobCode.toLowerCase()}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      processedRows: rows.length,
      totalRows: total,
      summary: `Xuất ${rows.length} chứng từ thu/chi`,
    };
  }

  if (job.type === 'export_stock_movements') {
    const StockMovement = getStockMovementModel(conn);
    const query: Record<string, unknown> = {
      ...buildDateRangeFilter('createdAt', filters),
    };
    if (typeof filters.movementType === 'string' && filters.movementType) {
      query.type = filters.movementType;
    }

    const total = Math.min(MAX_EXPORT_ROWS, await StockMovement.countDocuments(query));
    const headers = [
      'Mã phiếu kho',
      'Loại phiếu',
      'SKU',
      'Sản phẩm',
      'Kho nguồn',
      'Kho nhận',
      'Biến động SL',
      'Tồn sau giao dịch',
      'Tham chiếu',
      'Người thực hiện',
      'Ghi chú',
      'Ngày tạo',
    ];
    const rows: unknown[][] = [];

    for (let skip = 0; skip < total; skip += EXPORT_BATCH_SIZE) {
      const batch = await StockMovement.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(EXPORT_BATCH_SIZE)
        .lean();
      if (batch.length === 0) break;
      for (const doc of batch) {
        rows.push([
          doc.movementCode,
          doc.type,
          doc.productSku ?? '',
          doc.productName,
          doc.warehouseName ?? '',
          doc.toWarehouseName ?? '',
          doc.quantityDelta ?? 0,
          doc.balanceAfter ?? 0,
          doc.referenceCode ?? '',
          doc.actor ?? '',
          doc.note ?? '',
          formatShortDate(doc.createdAt),
        ]);
      }
      await onProgress(rows.length, total);
    }

    return {
      content: formatCsvDocument(headers, rows),
      fileName: `stock-movements-${dateTag}-${job.jobCode.toLowerCase()}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      processedRows: rows.length,
      totalRows: total,
      summary: `Xuất ${rows.length} dòng thẻ kho`,
    };
  }

  // Default: export_inventory (current product inventory valuation)
  const Product = getProductModel(conn);
  const query: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (typeof filters.status === 'string' && filters.status) query.status = filters.status;

  const total = Math.min(MAX_EXPORT_ROWS, await Product.countDocuments(query));
  const headers = [
    'SKU',
    'Tên sản phẩm',
    'Loại SP',
    'ĐVT',
    'Tồn kho',
    'Giá vốn (VND)',
    'Giá trị tồn (VND)',
    'Giá bán (VND)',
    'Trạng thái',
    'Cập nhật',
  ];
  const rows: unknown[][] = [];

  for (let skip = 0; skip < total; skip += EXPORT_BATCH_SIZE) {
    const batch = await Product.find(query)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(EXPORT_BATCH_SIZE)
      .lean();
    if (batch.length === 0) break;
    for (const doc of batch) {
      const stock = Math.max(0, Number(doc.stock) || 0);
      const costPrice = Math.max(0, Number(doc.costPrice) || 0);
      rows.push([
        doc.sku,
        extractLocalizedString(doc.name, 'vi', doc.sku),
        doc.productType ?? 'simple',
        doc.uom ?? 'Cái',
        stock,
        costPrice,
        stock * costPrice,
        Number(doc.price) || 0,
        doc.status,
        formatShortDate(doc.updatedAt ?? doc.createdAt),
      ]);
    }
    await onProgress(rows.length, total);
  }

  return {
    content: formatCsvDocument(headers, rows),
    fileName: `inventory-stock-${dateTag}-${job.jobCode.toLowerCase()}.csv`,
    mimeType: 'text/csv; charset=utf-8',
    processedRows: rows.length,
    totalRows: total,
    summary: `Xuất tồn kho ${rows.length} sản phẩm`,
  };
}

export async function runBackgroundJob(
  conn: Connection,
  jobId: string,
  requestId = 'bg-job'
): Promise<BackgroundJobSummary | null> {
  const BackgroundJob = getBackgroundJobModel(conn);

  const claimed = await BackgroundJob.findOneAndUpdate(
    { _id: jobId, status: 'queued' },
    { $set: { status: 'running', progress: 5, startedAt: new Date(), error: '' } },
    { new: true }
  ).lean();

  if (!claimed) {
    return null;
  }

  const jobDoc = claimed as unknown as BackgroundJobDoc & { _id: { toString: () => string } };
  emitJobProgress(serializeBackgroundJob(jobDoc));

  try {
    const result = await generateExportContent(conn, jobDoc, async (processedRows, totalRows) => {
      const pct =
        totalRows > 0
          ? Math.min(95, Math.max(10, Math.round((processedRows / totalRows) * 90) + 5))
          : 90;
      await updateAndEmitProgress(conn, jobId, {
        progress: pct,
        processedRows,
        totalRows,
      });
    });

    const byteSize = Buffer.byteLength(result.content, 'utf8');
    if (byteSize > MAX_JOB_CONTENT_BYTES) {
      throw new ServiceError(
        413,
        `Generated job output exceeds ${Math.round(MAX_JOB_CONTENT_BYTES / (1024 * 1024))} MB limit`
      );
    }

    const sha256 = crypto.createHash('sha256').update(result.content, 'utf8').digest('hex');
    const completedAt = new Date();

    const finished = await BackgroundJob.findByIdAndUpdate(
      jobId,
      {
        $set: {
          status: 'completed',
          progress: 100,
          processedRows: result.processedRows,
          totalRows: result.totalRows,
          fileName: result.fileName,
          mimeType: result.mimeType,
          content: result.content,
          byteSize,
          sha256,
          summary: result.summary,
          completedAt,
        },
      },
      { new: true }
    )
      .select('-content')
      .lean();

    if (!finished) return null;

    const summaryObj = serializeBackgroundJob(
      finished as unknown as Omit<BackgroundJobDoc, 'content'> & {
        _id: { toString: () => string };
      }
    );
    emitJobProgress(summaryObj);

    const notifCategory =
      jobDoc.type === 'export_finance'
        ? 'finance'
        : jobDoc.type === 'export_inventory' || jobDoc.type === 'export_stock_movements'
          ? 'inventory'
          : jobDoc.type === 'export_orders'
            ? 'order'
            : 'system';

    await pushAdminNotification(conn, {
      title: `${jobDoc.type === 'snapshot_backup' ? 'Sao lưu hoàn tất' : 'Xuất báo cáo hoàn tất'}: ${jobDoc.jobCode}`,
      message: `${result.summary} · ${(byteSize / 1024).toFixed(1)} KB`,
      category: notifCategory,
      severity: 'success',
      actor: jobDoc.createdByName || 'Hệ thống',
    });

    await getAuditLogModel(conn)
      .create({
        module: 'settings',
        action: jobDoc.type === 'snapshot_backup' ? 'backup_job_completed' : 'export_job_completed',
        summary: `${jobDoc.jobCode} · ${result.summary} (${byteSize} bytes)`,
        actor: jobDoc.createdByName || 'Hệ thống',
        targetCode: jobDoc.jobCode,
        severity: 'info',
      })
      .catch(() => {});

    return summaryObj;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Background job execution failed';
    logServerEvent('error', 'system.job.failed', requestId, {
      jobId,
      jobCode: jobDoc.jobCode,
      type: jobDoc.type,
      reason: message,
    });
    await updateAndEmitProgress(conn, jobId, {
      status: 'failed',
      error: message,
      completedAt: new Date(),
    });
    return null;
  }
}

export async function enqueueBackgroundJob(
  conn: Connection,
  params: {
    type: BackgroundJobType;
    filters?: Record<string, unknown>;
    trigger?: BackgroundJobTrigger;
    retentionDays?: number;
    user: ServiceActor;
    requestId: string;
    dispatchAsync?: boolean;
  }
): Promise<BackgroundJobSummary> {
  const BackgroundJob = getBackgroundJobModel(conn);
  const now = new Date();
  const suffix = `${String(now.getTime()).slice(-4)}${String(Math.floor(10 + Math.random() * 89))}`;
  const prefix = params.type === 'snapshot_backup' ? 'BAK' : 'EXP';
  const jobCode = `${prefix}-${now.getFullYear().toString().slice(-2)}${String(
    now.getMonth() + 1
  ).padStart(2, '0')}-${suffix}`;

  const retentionDays = Math.max(1, params.retentionDays ?? 7);
  const expiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);
  const createdByName = resolveActorLabel(params.user);

  const created = await BackgroundJob.create({
    jobCode,
    type: params.type,
    status: 'queued',
    progress: 0,
    processedRows: 0,
    totalRows: 0,
    filters: params.filters ?? {},
    trigger: params.trigger ?? 'manual',
    createdById: params.user.id ?? '',
    createdByName,
    expiresAt,
  });

  const jobSummary = serializeBackgroundJob(
    created.toObject() as unknown as Omit<BackgroundJobDoc, 'content'> & {
      _id: { toString: () => string };
    }
  );
  emitJobProgress(jobSummary);

  if (params.dispatchAsync !== false) {
    const jobId = jobSummary.id;
    setImmediate(() => {
      void runBackgroundJob(conn, jobId, params.requestId);
    });
  }

  return jobSummary;
}

export async function triggerScheduledBackup(
  conn: Connection,
  params: {
    minIntervalHours: number;
    retentionDays: number;
    force: boolean;
    sync: boolean;
    user: ServiceActor;
    requestId: string;
  }
) {
  const BackgroundJob = getBackgroundJobModel(conn);
  if (!params.force) {
    const cutoff = new Date(Date.now() - params.minIntervalHours * 60 * 60 * 1000);
    const recent = await BackgroundJob.findOne({
      type: 'snapshot_backup',
      status: { $in: ['queued', 'running', 'completed'] },
      createdAt: { $gte: cutoff },
    })
      .sort({ createdAt: -1 })
      .select('-content')
      .lean();

    if (recent) {
      return {
        skipped: true as const,
        reason: `Recent snapshot backup exists within the last ${params.minIntervalHours}h`,
        job: serializeBackgroundJob(
          recent as unknown as Omit<BackgroundJobDoc, 'content'> & {
            _id: { toString: () => string };
          }
        ),
      };
    }
  }

  const queued = await enqueueBackgroundJob(conn, {
    type: 'snapshot_backup',
    filters: { scheduled: true, retentionDays: params.retentionDays },
    trigger: 'scheduled',
    retentionDays: params.retentionDays,
    user: params.user,
    requestId: params.requestId,
    dispatchAsync: !params.sync,
  });

  if (params.sync) {
    const finished = await runBackgroundJob(conn, queued.id, params.requestId);
    return {
      skipped: false as const,
      job: finished ?? queued,
    };
  }

  return {
    skipped: false as const,
    job: queued,
  };
}
