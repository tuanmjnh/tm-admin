import { Inventory } from '~~/server/models/Inventory'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { Supplier } from '~~/server/models/Supplier'
import { Item } from '~~/server/models/Item'
import { Warehouse } from '~~/server/models/Warehouse'
import { Types } from 'mongoose'

export default defineEventHandler(async (event) => {
  const itemId = getRouterParam(event, 'id')
  const query = getQuery(event)
  const variantId = query.variantId as string

  if (!itemId) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'Item ID is required' })

  try {
    const filter: any = { itemId }
    if (variantId) {
      filter.variantId = variantId
    }

    // 1. Fetch aggregates (Incoming)
    // Filter for orders that are in a state of "coming in" (not draft, completed, or cancelled)
    const incomingStatuses = ['ordered', 'receiving', 'pending']
    const [variantIncomingAgg, warehouseIncomingAgg] = await Promise.all([
      PurchaseOrder.aggregate([
        {
          $match: {
            status: { $in: incomingStatuses },
            isDeleted: false,
            'items.itemId': new Types.ObjectId(itemId)
          }
        },
        { $unwind: '$items' },
        { $match: { 'items.itemId': new Types.ObjectId(itemId) } },
        {
          $group: {
            _id: '$items.variantId',
            incoming: {
              $sum: {
                $max: [0, { $subtract: ['$items.quantity', { $ifNull: ['$items.receivedQuantity', 0] }] }]
              }
            }
          }
        }
      ]),
      PurchaseOrder.aggregate([
        {
          $match: {
            status: { $in: incomingStatuses },
            isDeleted: false,
            warehouseId: { $ne: null },
            'items.itemId': new Types.ObjectId(itemId)
          }
        },
        { $unwind: '$items' },
        { $match: { 'items.itemId': new Types.ObjectId(itemId) } },
        {
          $group: {
            _id: '$warehouseId',
            incoming: {
              $sum: {
                $max: [0, { $subtract: ['$items.quantity', { $ifNull: ['$items.receivedQuantity', 0] }] }]
              }
            }
          }
        }
      ])
    ])

    // 2. Fetch Variant-wise aggregates (Stock)
    const variantStockAgg = await Inventory.aggregate([
      { $match: { itemId: new Types.ObjectId(itemId) } },
      {
        $group: {
          _id: '$variantId',
          onHand: { $sum: '$quantityOnHand' },
          reserved: { $sum: '$quantityReserved' }
        }
      }
    ])

    // 3. Fetch Inventory Levels across all warehouses (for the specific item/variant)
    const inventories = await Inventory.find(filter)
      .populate('warehouseId', 'title code avatar') // Changed from 'name' to 'title' to match model
      .lean()

    const mappedInventories = inventories.map((inv: any) => {
      const inc = warehouseIncomingAgg.find(a => a._id?.toString() === inv.warehouseId?._id?.toString())
      return {
        _id: inv._id,
        warehouseId: inv.warehouseId?._id,
        warehouseName: inv.warehouseId?.title || inv.warehouseId?.name || 'Unknown',
        warehouseAvatar: inv.warehouseId?.avatar,
        warehouseCode: inv.warehouseId?.code,
        quantityOnHand: inv.quantityOnHand || 0,
        quantityReserved: inv.quantityReserved || 0,
        quantityIncoming: inc?.incoming || 0
      }
    })

    // 4. Get Item variants info and merge
    const product = await Item.findById(itemId).select('variants title sku type thumbnail variants').lean()

    const totalStock = {
      onHand: variantStockAgg.reduce((sum, a) => sum + (a.onHand || 0), 0),
      reserved: variantStockAgg.reduce((sum, a) => sum + (a.reserved || 0), 0),
      incoming: variantIncomingAgg.reduce((sum, a) => sum + (a.incoming || 0), 0)
    }

    const variantsStock: any[] = (product?.variants || []).map((v: any) => {
      const stock = variantStockAgg.find(a => a._id?.toString() === v._id?.toString())
      const inc = variantIncomingAgg.find(a => a._id?.toString() === v._id?.toString())
      return {
        _id: v._id,
        sku: v.sku,
        attributes: v.attributes,
        onHand: stock?.onHand || 0,
        reserved: stock?.reserved || 0,
        incoming: inc?.incoming || 0,
        available: (stock?.onHand || 0) - (stock?.reserved || 0)
      }
    })

    // Add Base/Unassigned Stock if it exists or if simple product
    const baseStock = variantStockAgg.find(a => !a._id)
    const baseInc = variantIncomingAgg.find(a => !a._id)

    if (product?.type === 'simple' || baseStock || baseInc) {
      variantsStock.unshift({
        _id: 'default',
        sku: product?.sku,
        attributes: [],
        onHand: baseStock?.onHand || 0,
        reserved: baseStock?.reserved || 0,
        incoming: baseInc?.incoming || 0,
        available: (baseStock?.onHand || 0) - (baseStock?.reserved || 0),
        isBase: true
      })
    }

    // Add Total row for variable products with multiple entries
    // if (product?.type === 'variable' && variantsStock.length > 1) {
    //   variantsStock.unshift({
    //     _id: 'total',
    //     sku: 'TOTAL',
    //     attributes: [{ k: 'Summary', v: 'All Variants' }],
    //     onHand: totalStock.onHand,
    //     reserved: totalStock.reserved,
    //     incoming: totalStock.incoming,
    //     available: totalStock.onHand - totalStock.reserved,
    //     isTotal: true
    //   })
    // }

    // 5. Find Last Supplier
    const poFilter: any = {
      status: 'completed',
      isDeleted: false,
      'items.itemId': itemId
    }
    if (variantId) poFilter['items.variantId'] = variantId

    const lastPO = await PurchaseOrder.findOne(poFilter)
      .sort({ createdAt: -1 })
      .populate('supplierId', 'title code phone')
      .lean() as any

    const lastSupplier = lastPO?.supplierId || null

    // 6. Find Potential Suppliers
    const potentialSuppliers = await Supplier.find({
      itemsSupplied: itemId,
      isDeleted: false,
      status: 'active'
    })
      .select('title code phone')
      .limit(5)
      .lean()

    // 6. Find all warehouses relevant to this item (either has stock or incoming)
    const warehouseIds = [
      ...new Set([
        ...mappedInventories.map(i => i.warehouseId?.toString()),
        ...warehouseIncomingAgg.map(a => a._id?.toString())
      ])
    ].filter(Boolean)

    // Populate missing warehouse info for those with only incoming
    const finalInventories = await Promise.all(warehouseIds.map(async (whId) => {
      const existing = mappedInventories.find(i => i.warehouseId?.toString() === whId)
      if (existing) return existing

      const wh = await Warehouse.findById(whId).select('title code avatar').lean() as any
      const inc = warehouseIncomingAgg.find(a => a._id?.toString() === whId)

      return {
        _id: new Types.ObjectId(),
        warehouseId: wh?._id,
        warehouseName: wh?.title || 'Unknown',
        warehouseAvatar: wh?.avatar,
        warehouseCode: wh?.code,
        quantityOnHand: 0,
        quantityReserved: 0,
        quantityIncoming: inc?.incoming || 0
      }
    }))

    return {
      success: true,
      data: finalInventories,
      variantsStock,
      lastSupplier,
      potentialSuppliers,
      product: {
        title: product?.title,
        sku: product?.sku,
        image: getImage(product?.thumbnail)
      }
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})
