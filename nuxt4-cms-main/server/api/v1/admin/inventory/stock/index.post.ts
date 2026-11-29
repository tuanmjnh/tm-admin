import mongoose from 'mongoose'
import { Warehouse } from '~~/server/models/Warehouse'
import { Item } from '~~/server/models/Item'
import * as inventoryService from '~~/server/services/inventory.service'
import { cleanId } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  const body = await readBody(event)
  const user: any = event.context.user
  const { type, warehouse, toWarehouse, items, note, reference } = body

  if (!items || items.length === 0) {
    throw createError({ statusCode: 400, message: 'No items provided', statusMessage: 'error.validation' })
  }

  const session = await mongoose.startSession()
  session.startTransaction()

  try {
    // 1. Validate Warehouse
    const warehouseDoc = await Warehouse.findById(warehouse).session(session)
    if (!warehouseDoc) throw new Error('Warehouse not found')

    let toWarehouseDoc: any = null
    if (type === 'transfer') {
      if (!toWarehouse) throw new Error('Destination warehouse required for transfer')
      toWarehouseDoc = await Warehouse.findById(toWarehouse).session(session)
      if (!toWarehouseDoc) throw new Error('Destination warehouse not found')
    }

    for (const i of items) {
      const cleanItemId = cleanId(i.item)
      const item = await Item.findById(cleanItemId).session(session)
      if (!item) throw new Error(`Item ${cleanItemId} not found`)

      const quantity = Number(i.quantity)
      if (quantity <= 0) throw new Error('Quantity must be greater than 0')

      // Variant validation if id provided
      const variantId = i.variant || null

      // Mapping input type to Transaction Type
      let trxType: Models.InventoryTransaction['type']
      let targetReferenceModel: Models.InventoryTransaction['referenceModel'] = 'InventoryAdjustment'

      if (type === 'import' || type === 'purchase_order') trxType = 'import'
      else if (type === 'export' || type === 'sell_order') trxType = 'export'
      else if (type === 'return_order') trxType = 'return_in'
      else if (type === 'damaged') trxType = 'adjustment_dec'
      else if (type === 'transfer') trxType = 'transfer_out' // Primary action for starting
      else trxType = 'adjustment_inc' // Default fallback

      if (type === 'transfer') {
        // Handle Transfer (Out from A, In to B)
        targetReferenceModel = 'InventoryTransfer'

        // 1. Transfer Out from Source
        await inventoryService.modifyStock(session, {
          itemId: item._id.toString(),
          variantId,
          warehouseId: warehouse,
          quantityChange: -quantity,
          type: 'transfer_out',
          referenceId: new mongoose.Types.ObjectId(), // We should ideally create an InventoryTransfer doc
          referenceCode: reference,
          referenceModel: 'InventoryTransfer',
          reason: note || `Transfer to ${toWarehouseDoc.title || toWarehouseDoc.name}`,
          userId: user?.userId || null
        })

        // 2. Transfer In to Destination
        await inventoryService.modifyStock(session, {
          itemId: item._id.toString(),
          variantId,
          warehouseId: toWarehouse,
          quantityChange: quantity,
          type: 'transfer_in',
          referenceId: new mongoose.Types.ObjectId(), // Use same dummy ID or link to doc
          referenceCode: reference,
          referenceModel: 'InventoryTransfer',
          reason: note || `Transfer from ${warehouseDoc.title || warehouseDoc.name}`,
          userId: user?.userId || null
        })
      } else {
        // Handle Simple Adjustment (Import, Export, Return, Damage, Adjustment)
        await inventoryService.modifyStock(session, {
          itemId: item._id.toString(),
          variantId,
          warehouseId: warehouse,
          quantityChange: (trxType === 'export' || trxType === 'adjustment_dec') ? -quantity : quantity,
          type: trxType,
          referenceId: new mongoose.Types.ObjectId(),
          referenceCode: reference,
          referenceModel: targetReferenceModel,
          reason: note,
          userId: user?.userId || null
        })
      }
    }

    await session.commitTransaction()
    return { success: true }
  } catch (error: any) {
    await session.abortTransaction()
    throw createError({ statusCode: 400, message: error.message, statusMessage: 'error.operation_failed' })
  } finally {
    session.endSession()
  }
})
