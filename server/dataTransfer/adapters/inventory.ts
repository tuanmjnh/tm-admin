import 'server-only';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel, type StockMovementType } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { ImportRowError, type DataFieldDef, type DataRow, type EntityAdapter } from '../types';
import { asEnum, asInt, asText } from './shared';

const ADJUST_TYPES = ['set', 'import', 'export', 'adjust'] as const;
type InventoryImportType = (typeof ADJUST_TYPES)[number];

const FIELDS: readonly DataFieldDef[] = [
  { key: 'sku', label: { vi: 'Mã SKU sản phẩm', en: 'Product SKU' }, required: true },
  { key: 'variantSku', label: { vi: 'Mã SKU biến thể', en: 'Variant SKU' } },
  { key: 'productName', label: { vi: 'Tên sản phẩm', en: 'Product Name' } },
  { key: 'warehouseCode', label: { vi: 'Mã kho', en: 'Warehouse Code' } },
  { key: 'warehouseName', label: { vi: 'Tên kho', en: 'Warehouse Name' } },
  { key: 'quantity', label: { vi: 'Số lượng', en: 'Quantity' }, required: true },
  {
    key: 'adjustmentType',
    label: { vi: 'Loại thao tác (set|import|export|adjust)', en: 'Action (set|import|export|adjust)' },
  },
  { key: 'referenceCode', label: { vi: 'Mã chứng từ tham chiếu', en: 'Reference Code' } },
  { key: 'note', label: { vi: 'Ghi chú kiểm kho', en: 'Note' } },
];

function extractName(raw: unknown): string {
  if (!raw) return '';
  if (raw instanceof Map) return String(raw.get('vi') ?? raw.get('en') ?? '').trim();
  if (typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    return String(rec.vi ?? rec.en ?? '').trim();
  }
  return String(raw).trim();
}

export const inventoryAdapter: EntityAdapter = {
  key: 'inventory',
  module: 'inventory',
  title: { vi: 'Tồn kho & Điều chỉnh kho', en: 'Inventory & Stock Adjustments' },
  description: {
    vi: 'Xuất số dư tồn kho hiện tại và nhập phiếu kiểm kê / nhập xuất tồn hàng loạt theo SKU & Kho',
    en: 'Export current stock balances and batch-import stock counts or warehouse adjustments by SKU',
  },
  fields: FIELDS,
  sampleRows: [
    {
      sku: 'BAN-AN-SOI-1M6',
      variantSku: '',
      productName: 'Bàn ăn gỗ Sồi tự nhiên 1m6',
      warehouseCode: 'KHO-CHINH',
      warehouseName: 'Kho chính',
      quantity: 15,
      adjustmentType: 'set',
      referenceCode: 'KK-2026-12',
      note: 'Kiểm kê định kỳ cuối năm',
    },
  ],
  async exportRows(conn): Promise<DataRow[]> {
    const Product = getProductModel(conn);
    const Warehouse = getWarehouseModel(conn);
    const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
    const fallbackCode = defaultWh?.code ?? 'KHO-CHINH';
    const fallbackName = defaultWh?.name ?? 'Kho chính';

    const products = await Product.find({ isDeleted: { $ne: true } })
      .sort({ sku: 1 })
      .limit(5000)
      .lean();

    const rows: DataRow[] = [];
    for (const prod of products) {
      const name = extractName(prod.name) || prod.sku;
      const variants = Array.isArray(prod.variants) ? prod.variants : [];
      if (variants.length > 0) {
        for (const v of variants) {
          rows.push({
            sku: prod.sku,
            variantSku: v.sku,
            productName: `${name} (${v.label || v.sku})`,
            warehouseCode: fallbackCode,
            warehouseName: fallbackName,
            quantity: v.stock ?? 0,
            adjustmentType: 'set',
            referenceCode: '',
            note: '',
          });
        }
      } else {
        rows.push({
          sku: prod.sku,
          variantSku: '',
          productName: name,
          warehouseCode: fallbackCode,
          warehouseName: fallbackName,
          quantity: prod.stock ?? 0,
          adjustmentType: 'set',
          referenceCode: '',
          note: '',
        });
      }
    }
    return rows;
  },
  normalize(row) {
    const sku = asText(row.sku).toUpperCase();
    const variantSku = asText(row.variantSku).toUpperCase();
    if (!sku && !variantSku) throw new ImportRowError('Thiếu mã SKU sản phẩm (sku)');

    const adjustmentType = asEnum<InventoryImportType>(
      row.adjustmentType,
      ADJUST_TYPES,
      'set',
      'Loại thao tác tồn kho'
    );
    const quantity = asInt(row.quantity, Number.NaN);
    if (!Number.isFinite(quantity)) {
      throw new ImportRowError('Số lượng (quantity) phải là số nguyên hợp lệ');
    }
    if ((adjustmentType === 'set' || adjustmentType === 'import' || adjustmentType === 'export') && quantity < 0) {
      throw new ImportRowError('Số lượng không được âm với thao tác set/import/export');
    }

    return {
      key: `${sku || variantSku}:${variantSku}:${asText(row.warehouseCode).toUpperCase() || 'DEFAULT'}`,
      payload: {
        sku: sku || variantSku,
        variantSku,
        warehouseCode: asText(row.warehouseCode).toUpperCase(),
        warehouseName: asText(row.warehouseName),
        quantity,
        adjustmentType,
        referenceCode: asText(row.referenceCode),
        note: asText(row.note),
      },
    };
  },
  async apply(conn, row, mode) {
    const Product = getProductModel(conn);
    const Warehouse = getWarehouseModel(conn);
    const StockMovement = getStockMovementModel(conn);

    const data = row.payload as {
      sku: string;
      variantSku: string;
      warehouseCode: string;
      warehouseName: string;
      quantity: number;
      adjustmentType: InventoryImportType;
      referenceCode: string;
      note: string;
    };

    const product = await Product.findOne({
      isDeleted: { $ne: true },
      $or: [
        { sku: data.sku },
        ...(data.variantSku ? [{ 'variants.sku': data.variantSku }] : []),
      ],
    });
    if (!product) {
      throw new ImportRowError(`Không tìm thấy sản phẩm có SKU "${data.sku}"`);
    }

    // Resolve warehouse
    let warehouse = data.warehouseCode
      ? await Warehouse.findOne({ code: data.warehouseCode }).lean()
      : null;
    if (!warehouse && data.warehouseName) {
      warehouse = await Warehouse.findOne({ name: data.warehouseName }).lean();
    }
    if (!warehouse) {
      warehouse = await Warehouse.findOne({ isDefault: true, active: true }).lean();
    }
    const warehouseId = warehouse ? String(warehouse._id) : 'wh-main';
    const warehouseName = warehouse?.name || data.warehouseName || 'Kho chính';

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const targetVariantIdx = data.variantSku
      ? variants.findIndex((v) => v.sku.toUpperCase() === data.variantSku)
      : -1;

    const currentQty =
      targetVariantIdx >= 0 ? Math.max(0, variants[targetVariantIdx].stock ?? 0) : Math.max(0, product.stock ?? 0);

    let nextQty = currentQty;
    let delta = 0;
    let movementType: StockMovementType = 'adjust';

    if (data.adjustmentType === 'set') {
      nextQty = Math.max(0, data.quantity);
      delta = nextQty - currentQty;
      movementType = 'adjust';
    } else if (data.adjustmentType === 'import') {
      delta = Math.abs(data.quantity);
      nextQty = currentQty + delta;
      movementType = 'import';
    } else if (data.adjustmentType === 'export') {
      delta = -Math.min(currentQty, Math.abs(data.quantity));
      nextQty = Math.max(0, currentQty + delta);
      movementType = 'export';
    } else {
      delta = data.quantity;
      nextQty = Math.max(0, currentQty + delta);
      movementType = 'adjust';
    }

    if (delta === 0 && mode === 'skip') {
      return 'skipped';
    }

    if (targetVariantIdx >= 0) {
      variants[targetVariantIdx].stock = nextQty;
      const totalStock = variants.reduce((sum, v) => sum + Math.max(0, v.stock ?? 0), 0);
      product.stock = totalStock;
      product.status = totalStock > 0 ? 'active' : 'out_of_stock';
      product.markModified('variants');
    } else {
      product.stock = nextQty;
      product.status = nextQty > 0 ? 'active' : 'out_of_stock';
    }
    await product.save();

    const movementCode = `DC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    await StockMovement.create({
      movementCode,
      type: movementType,
      productId: String(product._id),
      productSku: data.variantSku || product.sku,
      productName: extractName(product.name) || product.sku,
      warehouseId,
      warehouseName,
      toWarehouseId: '',
      toWarehouseName: '',
      quantityDelta: delta,
      balanceAfter: nextQty,
      referenceCode: data.referenceCode || 'DATA-CENTER',
      note: data.note || `Nhập tồn kho (${data.adjustmentType})`,
      actor: 'Data Center Import',
    });

    return 'updated';
  },
};
