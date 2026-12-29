import type { InventoryMode, InventoryPolicyConfig } from './systemConfig';

export interface InventoryCapabilityInput {
  policy?: Partial<InventoryPolicyConfig> | null;
  productManageStock?: boolean;
  isAdmin?: boolean;
  canInventoryView?: boolean;
  canInventoryCreate?: boolean;
  canInventoryEdit?: boolean;
  canInventoryDelete?: boolean;
  canProductEdit?: boolean;
  /** Optional module toggle override from tenant module registry */
  inventoryModuleEnabled?: boolean;
  purchasingModuleEnabled?: boolean;
}

export interface InventoryCapabilities {
  mode: InventoryMode;
  trackingEnabled: boolean;
  isMultiWarehouse: boolean;
  purchasingEnabled: boolean;
  tracksProductStock: boolean;
  allowNegativeStock: boolean;
  autoOutOfStockStatus: boolean;
  requireVoucherForStockAdjustment: boolean;
  defaultLowStockThreshold: number;
  canViewStock: boolean;
  canQuickAdjustStock: boolean;
  canCreateVouchers: boolean;
  canManageWarehouses: boolean;
  canDeleteWarehouses: boolean;
}

/**
 * Resolves effective inventory mode and RBAC-gated capabilities identically across
 * Admin UI views, forms, slideovers, and backend services.
 */
export function resolveInventoryCapabilities(
  input: InventoryCapabilityInput
): InventoryCapabilities {
  const rawMode: InventoryMode =
    input.policy?.mode === 'off' ||
    input.policy?.mode === 'simple' ||
    input.policy?.mode === 'full'
      ? input.policy.mode
      : 'full';

  const mode: InventoryMode =
    input.inventoryModuleEnabled === false ? 'off' : rawMode;

  const trackingEnabled = mode !== 'off';
  const isMultiWarehouse = mode === 'full';
  const purchasingEnabled =
    mode === 'full' && input.purchasingModuleEnabled !== false;

  const allowNegativeStock = trackingEnabled
    ? Boolean(input.policy?.allowNegativeStock)
    : true;
  const autoOutOfStockStatus = trackingEnabled
    ? input.policy?.autoOutOfStockStatus !== false
    : false;
  const requireVoucherForStockAdjustment = trackingEnabled
    ? Boolean(input.policy?.requireVoucherForStockAdjustment)
    : false;
  const defaultLowStockThreshold =
    typeof input.policy?.defaultLowStockThreshold === 'number' &&
    Number.isFinite(input.policy.defaultLowStockThreshold)
      ? Math.max(0, Math.round(input.policy.defaultLowStockThreshold))
      : 10;

  const tracksProductStock =
    trackingEnabled && input.productManageStock !== false;

  const isAdmin = Boolean(input.isAdmin);
  const canViewStock =
    trackingEnabled &&
    (isAdmin || Boolean(input.canInventoryView) || Boolean(input.canProductEdit));
  const canCreateVouchers =
    trackingEnabled && (isAdmin || Boolean(input.canInventoryCreate));
  const canQuickAdjustStock =
    trackingEnabled &&
    tracksProductStock &&
    !requireVoucherForStockAdjustment &&
    (isAdmin || Boolean(input.canInventoryCreate));
  const canManageWarehouses =
    isMultiWarehouse && (isAdmin || Boolean(input.canInventoryEdit));
  const canDeleteWarehouses =
    isMultiWarehouse && (isAdmin || Boolean(input.canInventoryDelete));

  return {
    mode,
    trackingEnabled,
    isMultiWarehouse,
    purchasingEnabled,
    tracksProductStock,
    allowNegativeStock,
    autoOutOfStockStatus,
    requireVoucherForStockAdjustment,
    defaultLowStockThreshold,
    canViewStock,
    canQuickAdjustStock,
    canCreateVouchers,
    canManageWarehouses,
    canDeleteWarehouses,
  };
}
