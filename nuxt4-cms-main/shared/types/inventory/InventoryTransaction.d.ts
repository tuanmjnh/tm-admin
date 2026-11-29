import type { InventoryTransactionType, InventoryRefModel } from '../utils/constants'

declare global {
  namespace Models {
    interface InventoryTransaction {
      _id: string
      code: string
      inventoryId: string | Inventory
      itemId: string | Item
      variantId?: string
      warehouseId: string | Warehouse

      type: InventoryTransactionType

      quantityChange: number
      previousQuantity: number
      newQuantity: number

      unitCost?: number
      totalValue?: number
      imeiCodes?: string[]

      referenceId?: string
      referenceCode?: string
      referenceModel: InventoryRefModel

      reason?: string
      performerId?: string | User

      createdAt?: number
      updatedAt?: number
    }
  }
}
