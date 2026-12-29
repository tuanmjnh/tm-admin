import type { Connection } from 'mongoose';
import { NextResponse } from 'next/server';
import type { InventoryMode } from '@/lib/systemConfig';
import { loadCompatSystemConfig } from '@/server/db/legacyCompat';

export type InventoryModeGuardResult =
  | { ok: true; mode: InventoryMode }
  | { ok: false; response: NextResponse };

export async function getActiveInventoryMode(conn: Connection): Promise<InventoryMode> {
  try {
    const loaded = await loadCompatSystemConfig(conn);
    const mode = loaded?.config?.inventory?.mode;
    if (mode === 'off' || mode === 'simple' || mode === 'full') {
      return mode;
    }
  } catch {
    // Keep safe default full mode when config document is unavailable
  }
  return 'full';
}

export async function requireInventoryMode(
  conn: Connection,
  options: {
    allowed: readonly InventoryMode[];
    code: 'INVENTORY_DISABLED' | 'MULTI_WAREHOUSE_DISABLED' | 'PURCHASING_DISABLED' | 'TRANSFER_DISABLED';
    message: string;
    headers?: HeadersInit;
  }
): Promise<InventoryModeGuardResult> {
  const mode = await getActiveInventoryMode(conn);
  if (!options.allowed.includes(mode)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: options.message,
          code: options.code,
          inventoryMode: mode,
        },
        { status: 403, headers: options.headers }
      ),
    };
  }
  return { ok: true, mode };
}

export function requireInventoryTrackingEnabled(
  conn: Connection,
  headers?: HeadersInit
): Promise<InventoryModeGuardResult> {
  return requireInventoryMode(conn, {
    allowed: ['simple', 'full'],
    code: 'INVENTORY_DISABLED',
    message: 'Chế độ Chỉ bán hàng đang bật: tính năng quản lý kho hiện đang tạm khóa.',
    headers,
  });
}

export function requireMultiWarehouseEnabled(
  conn: Connection,
  headers?: HeadersInit
): Promise<InventoryModeGuardResult> {
  return requireInventoryMode(conn, {
    allowed: ['full'],
    code: 'MULTI_WAREHOUSE_DISABLED',
    message: 'Chế độ đa kho chỉ khả dụng khi cấu hình Kho hàng ở mức Đầy đủ (full).',
    headers,
  });
}

export function requirePurchasingEnabled(
  conn: Connection,
  headers?: HeadersInit
): Promise<InventoryModeGuardResult> {
  return requireInventoryMode(conn, {
    allowed: ['full'],
    code: 'PURCHASING_DISABLED',
    message: 'Phân hệ nhập hàng chỉ khả dụng khi cấu hình Kho hàng ở mức Đầy đủ (full).',
    headers,
  });
}
