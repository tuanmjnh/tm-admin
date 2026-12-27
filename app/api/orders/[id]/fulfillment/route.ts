import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import {
  getDeliveryDispatchModel,
  serializeDeliveryDispatch,
  type DeliveryDispatchDoc,
} from '@/server/models/DeliveryDispatch';
import {
  getPurchaseOrderModel,
  type PurchaseOrderDoc,
} from '@/server/models/PurchaseOrder';
import {
  getShipmentModel,
  serializeShipment,
  type ShipmentDoc,
} from '@/server/models/Shipment';
import { computeOrderAllocationSummary } from '@/server/shipping/dispatchAllocation';
import { serializeOrder } from '@/server/services/orderService';
import { serializePurchaseOrder } from '@/server/services/purchasingService';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/orders/[id]/fulfillment
 * Unified real-time Order Fulfillment, Procurement (PO) & Multi-Stop Delivery Progress summary.
 * Links an Order (including project/tender metadata) with its PurchaseOrders and DeliveryDispatches.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid order identifier' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const Dispatch = getDeliveryDispatchModel(conn);
    const PurchaseOrder = getPurchaseOrderModel(conn);

    const orderDoc = (await Order.findById(id).lean()) as
      | (OrderDoc & { _id: { toString: () => string } })
      | null;
    if (!orderDoc) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404, headers });
    }

    const explicitPoIds = Array.isArray(orderDoc.linkedPurchaseOrderIds)
      ? orderDoc.linkedPurchaseOrderIds.filter((poId) => Types.ObjectId.isValid(poId))
      : [];

    const poFilter: Record<string, unknown> = {
      isDeleted: { $ne: true },
      $or: [
        { linkedOrderId: id },
        ...(explicitPoIds.length > 0 ? [{ _id: { $in: explicitPoIds } }] : []),
      ],
    };

    const Shipment = getShipmentModel(conn);
    const [dispatchDocs, poDocs, shipmentDocs] = await Promise.all([
      Dispatch.find({ orderId: id, isDeleted: { $ne: true } })
        .sort({ scheduledDate: 1, stopOrder: 1, createdAt: 1 })
        .lean(),
      PurchaseOrder.find(poFilter).sort({ createdAt: -1 }).lean(),
      Shipment.find({
        $or: [{ orderId: id }, ...(orderDoc.orderCode ? [{ orderCode: orderDoc.orderCode }] : [])],
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const order = serializeOrder(orderDoc);
    const allocation = computeOrderAllocationSummary(
      orderDoc.items ?? [],
      dispatchDocs as unknown as Array<DeliveryDispatchDoc & { _id: { toString: () => string } }>
    );

    const dispatches = dispatchDocs.map((d) =>
      serializeDeliveryDispatch(
        d as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
      )
    );

    const purchaseOrders = poDocs.map((p) =>
      serializePurchaseOrder(
        p as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
      )
    );

    const shipments = shipmentDocs.map((s) =>
      serializeShipment(s as unknown as ShipmentDoc & { _id: { toString: () => string } })
    );

    const activePos = purchaseOrders.filter((p) => p.status !== 'cancelled');
    const activeStops = dispatches.filter((d) => d.status !== 'cancelled');

    const totalOrderedQty = allocation.reduce((sum, a) => sum + a.orderedQty, 0);
    const totalAllocatedQty = allocation.reduce((sum, a) => sum + a.allocatedQty, 0);
    const totalDeliveredQty = allocation.reduce((sum, a) => sum + a.deliveredQty, 0);

    const totalPurchasedQty = activePos.reduce(
      (sum, po) => sum + po.items.reduce((s, l) => s + (l.quantity || 0), 0),
      0
    );
    const totalReceivedQty = activePos.reduce(
      (sum, po) => sum + po.items.reduce((s, l) => s + (l.receivedQuantity || 0), 0),
      0
    );
    const estimatedCost = activePos.reduce((sum, po) => sum + (po.total || 0), 0);
    const estimatedGrossMargin = Math.max(0, order.total) - estimatedCost;

    const completedStopCount = activeStops.filter(
      (s) => s.status === 'delivered' || s.status === 'accepted'
    ).length;

    const procurementPct =
      totalOrderedQty > 0
        ? Math.min(100, Math.round((totalReceivedQty / totalOrderedQty) * 100))
        : 0;
    const dispatchPct =
      totalOrderedQty > 0
        ? Math.min(100, Math.round((totalAllocatedQty / totalOrderedQty) * 100))
        : 0;
    const deliveryPct =
      totalOrderedQty > 0
        ? Math.min(100, Math.round((totalDeliveredQty / totalOrderedQty) * 100))
        : 0;

    const activeShipments = shipments.filter((s) => s.status !== 'cancelled');
    const totalShippingCost =
      activeStops.reduce((sum, s) => sum + (s.shippingFee || 0), 0) +
      activeShipments.reduce((sum, s) => sum + (s.shippingFee || 0), 0);

    return NextResponse.json(
      {
        connected: true,
        order,
        allocation,
        dispatches,
        purchaseOrders,
        shipments,
        totals: {
          totalOrderedQty,
          totalPurchasedQty,
          totalReceivedQty,
          totalAllocatedQty,
          totalDeliveredQty,
          procurementPct,
          dispatchPct,
          deliveryPct,
          estimatedCost,
          estimatedGrossMargin,
          totalShippingCost,
          stopCount: activeStops.length,
          completedStopCount,
          poCount: activePos.length,
          shipmentCount: activeShipments.length,
        },
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'orders.fulfillment.get_failed', requestId, {
      orderId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load order fulfillment progress' },
      { status: 500, headers }
    );
  }
}
