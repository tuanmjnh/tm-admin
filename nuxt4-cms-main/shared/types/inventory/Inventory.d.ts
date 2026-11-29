export { }

declare global {
  namespace Models {
    interface Inventory {
      _id: string
      itemId: string | Item
      variantId?: string // Can be null or specific variant
      warehouseId: string | Warehouse

      sku?: string

      quantityOnHand: number
      quantityReserved: number

      binLocation?: string
      lowStockThreshold?: number

      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
