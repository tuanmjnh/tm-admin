import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex } from '@/server/models/Post';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateProductSchema } from '@/server/validation/schemas';
import { validateExternalMediaUrl } from '@/server/media/storage';
import {
  collectProductMediaRefs,
  validateAndPrepareProductModel3D,
} from '@/server/products/productModel3dHelper';
import { removeOwnerMediaUsages, syncOwnerMediaUsages } from '@/server/media/usageService';
import { hydrateLegacyProductMedia } from '@/server/products/legacyMediaFallback';
import { loadCompatSystemConfig } from '@/server/db/legacyCompat';
import { hasModuleAction } from '@/lib/permissions';
import { resolveInventoryCapabilities } from '@/lib/inventoryPolicy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
}

function sanitizeImageUrlField(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const validated = validateExternalMediaUrl(trimmed);
  return validated ? validated.url : '';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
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
    const Product = getProductModel(conn);
    const doc = await Product.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404, headers: baseHeaders });
    }
    const [hydrated] = await hydrateLegacyProductMedia(conn, [
      doc as unknown as Record<string, unknown> & { _id: { toString: () => string } },
    ]);
    return NextResponse.json(
      { connected: true, item: serializeProduct(hydrated) },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'products.get_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load product' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product update payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const Product = getProductModel(conn);

    // Atomic non-negative stock adjustment when stockDelta is provided
    if (parsed.data.stockDelta !== undefined) {
      const { config: sysConfig } = await loadCompatSystemConfig(conn);
      const isAdminUser = auth.user?.role === 'root' || auth.user?.role === 'admin';
      const invCaps = resolveInventoryCapabilities({
        policy: sysConfig?.inventory,
        isAdmin: isAdminUser,
        canInventoryCreate: hasModuleAction(
          auth.user?.permissions,
          'inventory',
          'create',
          isAdminUser
        ),
      });

      if (!invCaps.trackingEnabled) {
        return NextResponse.json(
          { error: 'Chế độ chỉ bán hàng đang tắt quản lý tồn kho.' },
          { status: 400, headers: baseHeaders }
        );
      }
      if (!invCaps.canCreateVouchers) {
        return NextResponse.json(
          { error: 'Tài khoản không có quyền điều chỉnh tồn kho (inventory.create).' },
          { status: 403, headers: baseHeaders }
        );
      }
      if (invCaps.requireVoucherForStockAdjustment) {
        return NextResponse.json(
          { error: 'Chính sách kho yêu cầu điều chỉnh tồn qua phiếu Nhập/Xuất/Kiểm kê.' },
          { status: 403, headers: baseHeaders }
        );
      }

      const targetProd = await Product.findById(id).select('manageStock').lean();
      if (!targetProd) {
        return NextResponse.json(
          { error: 'Insufficient stock or product not found' },
          { status: 404, headers: baseHeaders }
        );
      }
      if (targetProd.manageStock === false) {
        return NextResponse.json(
          { error: 'Sản phẩm này không theo dõi tồn kho.' },
          { status: 400, headers: baseHeaders }
        );
      }

      const delta = parsed.data.stockDelta;
      const query: Record<string, unknown> = { _id: id };
      if (delta < 0) {
        query.stock = { $gte: Math.abs(delta) };
      }

      const adjusted = await Product.findOneAndUpdate(
        query,
        { $inc: { stock: delta } },
        { new: true }
      );

      if (!adjusted) {
        return NextResponse.json(
          { error: 'Insufficient stock or product not found' },
          { status: 409, headers: baseHeaders }
        );
      }

      if (invCaps.autoOutOfStockStatus) {
        if (adjusted.stock === 0 && adjusted.status === 'active') {
          adjusted.status = 'out_of_stock';
          await adjusted.save();
        } else if (adjusted.stock > 0 && adjusted.status === 'out_of_stock') {
          adjusted.status = 'active';
          await adjusted.save();
        }
      }

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'products',
        action: 'Điều chỉnh tồn kho',
        summary: `${adjusted.sku} (${delta >= 0 ? `+${delta}` : delta} → ${adjusted.stock})`,
        targetCode: adjusted.sku,
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          item: serializeProduct(
            adjusted.toObject() as unknown as Record<string, unknown> & { _id: { toString: () => string } }
          ),
        },
        { headers: baseHeaders }
      );
    }

    const d = parsed.data;
    const updateDoc: Record<string, unknown> = {};
    if (d.sku !== undefined) updateDoc.sku = d.sku;
    if (d.barcode !== undefined) updateDoc.barcode = d.barcode;
    if (d.uom !== undefined) updateDoc.uom = d.uom;
    if (d.productType !== undefined) updateDoc.productType = d.productType;
    if (d.name !== undefined) updateDoc.name = d.name;
    if (d.slug !== undefined) {
      updateDoc.slug = d.slug;
      updateDoc.slugIndex = buildSlugIndex(d.slug);
    }
    if (d.description !== undefined) {
      updateDoc.description = sanitizeLocalizedHtmlMap(d.description);
    }
    if (d.categoryId !== undefined) updateDoc.categoryId = d.categoryId;
    if (d.categoryName !== undefined) updateDoc.categoryName = d.categoryName;
    if (d.price !== undefined) updateDoc.price = d.price;
    if (d.compareAtPrice !== undefined) updateDoc.compareAtPrice = d.compareAtPrice;
    if (d.costPrice !== undefined) updateDoc.costPrice = d.costPrice;
    if (d.lastImportPrice !== undefined) updateDoc.lastImportPrice = d.lastImportPrice;
    if (d.lowStockThreshold !== undefined) updateDoc.lowStockThreshold = d.lowStockThreshold;
    if (d.manageStock !== undefined) updateDoc.manageStock = d.manageStock;
    if (d.hasImei !== undefined) updateDoc.hasImei = d.hasImei;
    if (d.shipping !== undefined) updateDoc.shipping = d.shipping;
    if (d.thumbnail !== undefined) updateDoc.thumbnail = sanitizeImageUrlField(d.thumbnail);
    if (d.gallery !== undefined) {
      updateDoc.gallery = d.gallery.map(sanitizeImageUrlField).filter(Boolean);
    }
    if (d.tags !== undefined) updateDoc.tags = d.tags;
    if (d.attributes !== undefined) updateDoc.attributes = d.attributes;
    if (d.options !== undefined) updateDoc.options = d.options;
    if (d.variants !== undefined) {
      const cleanVariants = d.variants.map((v) => ({
        ...v,
        thumbnail: sanitizeImageUrlField(v.thumbnail),
      }));
      const skuSet = new Set<string>();
      for (const v of cleanVariants) {
        if (skuSet.has(v.sku)) {
          return NextResponse.json(
            { error: `Mã SKU biến thể bị trùng: ${v.sku}` },
            { status: 400, headers: baseHeaders }
          );
        }
        skuSet.add(v.sku);
      }
      updateDoc.variants = cleanVariants;
      if (d.productType === 'variable' && cleanVariants.length > 0) {
        updateDoc.stock = cleanVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
      }
    }
    if (d.stock !== undefined && updateDoc.stock === undefined) {
      updateDoc.stock = d.stock;
    }
    if (d.seo !== undefined) updateDoc.seo = d.seo;
    if (d.status !== undefined) updateDoc.status = d.status;
    if (d.editorPreference !== undefined) updateDoc.editorPreference = d.editorPreference;

    const unsetDoc: Record<string, 1> = {};
    let model3dAuditNote = '';
    if (d.model3d === null) {
      unsetDoc.model3d = 1;
      model3dAuditNote = 'gỡ mô hình 3D';
    } else if (d.model3d !== undefined) {
      const checked = await validateAndPrepareProductModel3D(conn, d.model3d);
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400, headers: baseHeaders });
      }
      updateDoc.model3d = checked.model3d;
      model3dAuditNote = `gắn mô hình 3D (${checked.model3d.format.toUpperCase()})`;
    }

    const updateOps: Record<string, unknown> = {};
    if (Object.keys(updateDoc).length > 0) updateOps.$set = updateDoc;
    if (Object.keys(unsetDoc).length > 0) updateOps.$unset = unsetDoc;

    const updated = await Product.findByIdAndUpdate(id, updateOps, {
      new: true,
      runValidators: true,
    }).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404, headers: baseHeaders });
    }

    const serialized = serializeProduct(
      updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
    );

    // Keep media_asset_usages synchronized whenever media fields or model3d change
    if (
      d.thumbnail !== undefined ||
      d.gallery !== undefined ||
      d.variants !== undefined ||
      d.model3d !== undefined
    ) {
      await syncOwnerMediaUsages(conn, {
        ownerCollection: 'products',
        ownerId: serialized.id,
        ownerLabel: `${serialized.sku} · ${serialized.name.vi || serialized.name.en || serialized.sku}`,
        refs: collectProductMediaRefs({
          thumbnail: serialized.thumbnail,
          gallery: serialized.gallery,
          variants: serialized.variants,
          model3d: serialized.model3d ?? null,
        }),
      });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: model3dAuditNote ? `Cập nhật sản phẩm (${model3dAuditNote})` : 'Cập nhật sản phẩm',
      summary: `${updated.sku} (${id})`,
      targetCode: updated.sku,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serialized,
      },
      { headers: baseHeaders }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate SKU or product slug' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'products.update_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update product' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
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
    const Product = getProductModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Product.findByIdAndDelete(id).lean()
      : await Product.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404, headers: baseHeaders });
    }
    if (permanent) {
      await removeOwnerMediaUsages(conn, 'products', id);
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: permanent ? 'Xóa vĩnh viễn sản phẩm' : 'Chuyển sản phẩm vào thùng rác',
      summary: `${deleted.sku ?? id} (${id})`,
      targetCode: deleted.sku ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deletedId: id, softDeleted: !permanent },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'products.delete_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete product' },
      { status: 500, headers: baseHeaders }
    );
  }
}
