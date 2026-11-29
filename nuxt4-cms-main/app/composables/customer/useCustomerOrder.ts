interface CartItem {
  itemId: string
  variantId?: string
  quantity: number
}

interface CheckoutData {
  items: readonly {
    readonly itemId: string
    readonly variantId?: string
    readonly quantity: number
  }[]
  customerInfo: {
    fullName: string
    phone: string
    email?: string
  }
  shippingAddress: {
    fullName: string
    phone: string
    street: string
    city: string
    country: string
  }
  paymentMethod?: 'cod' | 'banking'
  shippingFee?: number
  discountAmount?: number
  note?: string
  bankAccount?: string
}

interface ItemWithStock {
  _id: string
  title?: { en?: string; vi?: string }
  basePrice?: number
  salePrice?: number
  available_stock: number
  quantityOnHand?: number
  quantityReserved?: number
}

export const useCustomerOrder = () => {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const cart = ref<CartItem[]>([])

  /**
   * Calculate item price (use salePrice if available, otherwise basePrice)
   */
  const getItemPrice = (item: ItemWithStock | null | undefined): number => {
    if (!item) return 0
    return item.salePrice || item.basePrice || 0
  }

  /**
   * Calculate total price for cart items
   */
  const calculateTotal = (
    items: Array<{ price: number; quantity: number }>,
    shippingFee: number = 0,
    discountAmount: number = 0
  ) => {
    const itemsPrice = items.reduce((sum, item) => sum + (item.price * item.quantity), 0)
    const total = itemsPrice + shippingFee - discountAmount

    return {
      itemsPrice,
      shippingFee,
      discountAmount,
      total: Math.max(0, total)
    }
  }

  /**
   * Check if item has available stock
   */
  const hasAvailableStock = (item: ItemWithStock, requestedQty: number = 1): boolean => {
    return item.available_stock >= requestedQty
  }

  /**
   * Add item to cart
   */
  const addToCart = (itemId: string, variantId: string | undefined, quantity: number = 1) => {
    const existingItem = cart.value.find(
      (item) => item.itemId === itemId && item.variantId === variantId
    )

    if (existingItem) {
      existingItem.quantity += quantity
    } else {
      cart.value.push({ itemId, variantId, quantity })
    }

    // Save to localStorage
    if (process.client) {
      localStorage.setItem('cart', JSON.stringify(cart.value))
    }
  }

  /**
   * Remove item from cart
   */
  const removeFromCart = (itemId: string, variantId?: string) => {
    cart.value = cart.value.filter(
      (item) => !(item.itemId === itemId && item.variantId === variantId)
    )

    // Save to localStorage
    if (process.client) {
      localStorage.setItem('cart', JSON.stringify(cart.value))
    }
  }

  /**
   * Update cart item quantity
   */
  const updateCartQuantity = (itemId: string, variantId: string | undefined, quantity: number) => {
    const item = cart.value.find(
      (item) => item.itemId === itemId && item.variantId === variantId
    )

    if (item) {
      if (quantity <= 0) {
        removeFromCart(itemId, variantId)
      } else {
        item.quantity = quantity
      }

      // Save to localStorage
      if (process.client) {
        localStorage.setItem('cart', JSON.stringify(cart.value))
      }
    }
  }

  /**
   * Clear cart
   */
  const clearCart = () => {
    cart.value = []

    if (process.client) {
      localStorage.removeItem('cart')
    }
  }

  /**
   * Load cart from localStorage
   */
  const loadCart = () => {
    if (process.client) {
      const savedCart = localStorage.getItem('cart')
      if (savedCart) {
        try {
          cart.value = JSON.parse(savedCart)
        } catch (e) {
          console.error('Failed to parse cart from localStorage', e)
          cart.value = []
        }
      }
    }
  }

  /**
   * Checkout - create order from cart using Customer API
   */
  const checkout = async (checkoutData: CheckoutData) => {
    loading.value = true
    error.value = null

    try {
      const response = await $api<{
        success: boolean
        data: {
          order: Models.Order
          paymentInfo?: any
        }
      }>(
        '/api/v1/customer/checkout',
        {
          method: 'POST',
          body: checkoutData
        }
      )

      if (!response.success) {
        throw new Error('Failed to create order')
      }

      // Clear cart after successful checkout
      clearCart()

      return response.data
    } catch (e: any) {
      error.value = e.message || 'Failed to checkout'
      throw e
    } finally {
      loading.value = false
    }
  }

  /**
   * Get customer's order history from Customer API
   */
  const getOrderHistory = async (params?: any) => {
    loading.value = true
    error.value = null

    try {
      const response = await $api<any>(`/api/v1/customer/orders`, {
        params
      })

      if (!response.success) throw new Error('Failed to get order history')

      return response.data
    } catch (e: any) {
      error.value = e.message || 'Failed to get order history'
      throw e
    } finally {
      loading.value = false
    }
  }

  /**
   * Get single order detail (Customer API)
   */
  const getOrderDetail = async (id: string) => {
    loading.value = true
    error.value = null

    try {
      const response = await $api<any>(`/api/v1/customer/orders/${id}`)
      if (!response.success) throw new Error('Failed to get order details')
      return response.data
    } catch (e: any) {
      error.value = e.message || 'Failed to get order details'
      throw e
    } finally {
      loading.value = false
    }
  }

  /**
   * Cancel order (Customer API)
   */
  const cancelOrder = async (orderId: string, reason?: string) => {
    loading.value = true
    error.value = null

    try {
      const response = await $api<{ success: boolean; data: Models.Order }>(
        '/api/v1/customer/orders/cancel',
        {
          method: 'POST',
          body: { orderId, reason }
        }
      )

      if (!response.success) {
        throw new Error('Failed to cancel order')
      }

      return response.data
    } catch (e: any) {
      error.value = e.message || 'Failed to cancel order'
      throw e
    } finally {
      loading.value = false
    }
  }

  // Load cart on mount
  if (import.meta.client) { // process.client
    onMounted(() => {
      loadCart()
    })
  }

  return {
    loading: readonly(loading),
    error: readonly(error),
    cart: readonly(cart),
    addToCart,
    removeFromCart,
    updateCartQuantity,
    clearCart,
    loadCart,
    checkout,
    getOrderHistory,
    getOrderDetail,
    cancelOrder,
    // Utility functions
    getItemPrice,
    calculateTotal,
    hasAvailableStock
  }
}
