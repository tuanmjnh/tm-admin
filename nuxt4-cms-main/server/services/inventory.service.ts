import mongoose from 'mongoose'
import { Inventory } from '~~/server/models/Inventory'
import { Item } from '~~/server/models/Item'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { notificationService } from '~~/server/services/notification.service'
import { cleanId } from '~~/server/utils/mongo.helper'

export const syncTotalStock = async (itemId: string, variantId?: string, externalSession?: mongoose.ClientSession) => {
  // Use a session for transaction
  const session = externalSession || await mongoose.startSession()
  if (!externalSession) session.startTransaction()

  try {
    const cleanItemId = cleanId(itemId)
    const item = await Item.findById(cleanItemId).session(session)
    if (!item) {
      if (!externalSession) await session.commitTransaction()
      return
    }

    // 1. Aggregate stock for ALL variants and the parent item in one go
    const stockResults = await Inventory.aggregate([
      { $match: { itemId: new mongoose.Types.ObjectId(cleanItemId as string) } },
      {
        $group: {
          _id: '$variantId',
          stock: { $sum: '$quantityOnHand' },
          reserved: { $sum: '$quantityReserved' }
        }
      }
    ]).session(session)

    const oldStock = item.stock || 0
    let totalStock = 0
    let totalReserved = 0

    // 2. Reset and sync variants
    const variantArray = (item.variants as any[]) || []
    if (variantArray.length > 0) {
      // Reset all variants first to handle deleted inventory
      variantArray.forEach(v => {
        v.stock = 0
        v.reserved = 0
      })

      // Update variants that have inventory
      for (const res of stockResults) {
        if (res._id) {
          const variant = (item.variants as any).id(res._id)
          if (variant) {
            variant.stock = res.stock || 0
            variant.reserved = res.reserved || 0
          }
        }
        totalStock += (res.stock || 0)
        totalReserved += (res.reserved || 0)
      }
    } else {
      // Simple product calculation
      totalStock = stockResults.reduce((sum, res) => sum + (res.stock || 0), 0)
      totalReserved = stockResults.reduce((sum, res) => sum + (res.reserved || 0), 0)
    }

    item.stock = totalStock
    item.reserved = totalReserved

    // Save with the current session
    await item.save({ session })

    // 3. Low Stock Alert
    const threshold = item.minStock || 5
    if (totalStock < threshold && oldStock >= threshold) {
      await notificationService.sendToAdmins({
        title: 'Low Stock Alert',
        message: `Item "${item.title?.vi || item.title?.en || 'N/A'}" SKU: ${item.sku} is running low (${totalStock} < ${threshold})`,
        type: 'inventory',
        priority: 'high',
        actionUrl: `/inventory/stock`
      })
    }

    if (!externalSession) await session.commitTransaction()
  } catch (error) {
    if (!externalSession) await session.abortTransaction()
    console.error('Sync Stock Error:', error)
    throw error
  } finally {
    if (!externalSession) session.endSession()
  }
}

/**
 * Modify Stock (Increase/Decrease)
 * Handles updates to Inventory, creates InventoryTransaction, and syncs Item stock.
 */
export const modifyStock = async (
  session: mongoose.ClientSession,
  params: {
    itemId: string
    variantId?: string | null
    warehouseId: string
    quantityChange: number // Positive for add, Negative for subtract
    type: Models.InventoryTransaction['type']
    referenceId: string | any
    referenceCode?: string
    referenceModel: Models.InventoryTransaction['referenceModel']
    unitCost?: number
    imeiCodes?: string[]
    reason?: string
    userId: string
  }
) => {
  const { itemId: rawItemId, variantId, warehouseId, quantityChange, type, referenceId, referenceCode, referenceModel, unitCost = 0, imeiCodes = [], reason, userId } = params
  const itemId = cleanId(rawItemId)

  if (quantityChange === 0) return

  // 1. Update Inventory Record
  const inventory = await Inventory.findOneAndUpdate(
    {
      itemId,
      variantId: variantId || null,
      warehouseId
    },
    {
      $inc: { quantityOnHand: quantityChange },
      $setOnInsert: { quantityReserved: 0 }
    },
    { returnDocument: 'after', upsert: true, session }
  )

  // 2. Create Transaction Log
  const previousQuantity = inventory.quantityOnHand - quantityChange
  const { InventoryTransaction } = await import('~~/server/models/InventoryTransaction')
  const code = await generateCodeCounter('INV', 'inventory_transactions', 'YYMM', 4, session)

  await InventoryTransaction.create([{
    code,
    inventoryId: inventory._id,
    itemId,
    variantId: variantId || null,
    warehouseId,
    type,
    quantityChange,
    previousQuantity,
    newQuantity: inventory.quantityOnHand,
    unitCost,
    totalValue: quantityChange * unitCost,
    imeiCodes,
    referenceId,
    referenceCode,
    referenceModel,
    reason,
    performerId: userId
  }] as any, { session })

  // 3. Sync Total Stock for the Item
  await syncTotalStock(itemId, variantId || undefined, session)

  // Trigger: Notification for important transactions
  if (['transfer_in', 'transfer_out', 'adjustment_inc', 'adjustment_dec', 'import', 'return_in', 'return_out'].includes(type)) {
    await notificationService.sendToAdmins({
      title: 'Inventory Transaction',
      message: `Stock ${quantityChange > 0 ? 'In' : 'Out'}: ${inventory.sku || itemId} (${quantityChange > 0 ? '+' : ''}${quantityChange}) - ${reason || type}`,
      type: 'inventory',
      actionUrl: `/inventory/transactions`
    })
  }

  return inventory
}

/**
 * Reserve Stock (Increase Reservation)
 */
export const reserveStock = async (
  session: mongoose.ClientSession,
  params: {
    itemId: string
    variantId?: string | null
    warehouseId: string
    quantity: number
  }
) => {
  const { itemId: rawItemId, variantId, warehouseId, quantity } = params
  const itemId = cleanId(rawItemId)
  if (quantity <= 0) return

  const inventory = await Inventory.findOneAndUpdate(
    { itemId, variantId: variantId || null, warehouseId },
    { $inc: { quantityReserved: quantity } },
    { returnDocument: 'after', session, upsert: true }
  )

  if (!inventory) throw new Error(`Inventory record could not be created for item ${itemId}`)
  await syncTotalStock(itemId, variantId || undefined, session)
}

/**
 * Release Reservation (Decrease Reservation)
 */
export const releaseStock = async (
  session: mongoose.ClientSession,
  params: {
    itemId: string
    variantId?: string | null
    warehouseId: string
    quantity: number
  }
) => {
  const { itemId: rawItemId, variantId, warehouseId, quantity } = params
  const itemId = cleanId(rawItemId)
  if (quantity <= 0) return

  const inventory = await Inventory.findOneAndUpdate(
    { itemId, variantId: variantId || null, warehouseId },
    { $inc: { quantityReserved: -Math.min(quantity, 1000000) } }, // Sanitizing
    { returnDocument: 'after', session }
  )

  if (inventory) {
    if (inventory.quantityReserved < 0) {
      inventory.quantityReserved = 0
      await inventory.save({ session })
    }
    await syncTotalStock(itemId, variantId || undefined, session)
  }
}
