export { }

declare global {
  namespace Models {

    interface CartItem {
      itemId: string | Item
      variantId?: string
      quantity: number
      updatedAt: number
    }

    interface Cart {
      _id: string
      userId?: string | User
      sessionId?: string
      items: CartItem[]
      updatedAt?: number
      createdAt?: number
    }
  }
}
