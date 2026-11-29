export const usePosSession = () => {
  const { t } = useI18n()
  const toast = useToast()

  // Local state for POS
  const cart = useState<any[]>('pos-cart', () => [])
  const currentCustomer = useState<string | null>('pos-customer', () => null)
  const discountAmount = useState<number>('pos-discount', () => 0)
  const note = useState<string>('pos-note', () => '')

  const loading = ref(false)

  const { getLocalizedValue } = useContentLocale()

  const hasAvailableStock = (item: any, variant?: any, quantity = 1, warehouseId?: string) => {
    const stock = variant ? (variant.stock || 0) : (item.stock || 0)
    const reserved = variant ? (variant.reserved || 0) : (item.reserved || 0)
    const available = stock - reserved

    const itemId = item._id
    const variantId = variant?._id

    // Check against items in the cart
    const existing = cart.value.find(i =>
      (i.itemId === itemId && i.variantId === variantId) || (i._id === item._id)
    )
    const inCart = existing ? existing.quantity : 0

    return available >= (inCart + quantity)
  }

  const addToCartFlattened = (item: any, quantity = 1, warehouseId?: string) => {
    const existingIndex = cart.value.findIndex(i => i._id === item._id && (!warehouseId || i.warehouseId === warehouseId))

    if (existingIndex !== -1) {
      cart.value[existingIndex].quantity += quantity
    } else {
      cart.value.push({
        ...item,
        itemName: getLocalizedValue(item.title),
        quantity,
        warehouseId: warehouseId || item.warehouseId
      })
    }
  }

  // Original addToCart (kept for compatibility)
  const addToCart = (item: any, variant?: any, quantity = 1, warehouseId?: string) => {
    const itemId = item._id
    const variantId = variant?._id

    const wId = warehouseId
      || (typeof item.warehouse === 'object' ? item.warehouse?._id : item.warehouse)
      || item.warehouseId
      || (typeof variant?.warehouse === 'object' ? variant.warehouse?._id : variant?.warehouse)
      || variant?.warehouseId

    const cartId = variantId ? `${itemId}-${variantId}` : `${itemId}-base`

    const existingItem = cart.value.find(i =>
      i._id === cartId && (!wId || i.warehouseId === wId)
    )

    if (existingItem) {
      existingItem.quantity += quantity
    } else {
      cart.value.push({
        _id: cartId,
        itemId,
        variantId,
        warehouseId: wId,
        sku: variant?.sku || item.sku,
        itemName: getLocalizedValue(variant?.title || item.title),
        price: variant?.salePrice || variant?.basePrice || item.salePrice || item.basePrice || 0,
        quantity,
        thumbnail: variant?.thumbnail || item.thumbnail,
        maxStock: variant ? (variant.stock - variant.reserved) : (item.stock - item.reserved)
      })
    }
  }

  const removeFromCart = (index: number) => {
    cart.value.splice(index, 1)
  }

  const clearCart = () => {
    cart.value = []
    currentCustomer.value = null
    discountAmount.value = 0
    note.value = ''
  }

  // POS Search API
  const posSearch = async (params: { q?: string, warehouseId?: string, categories?: string[], cursor?: string, limit?: number }) => {
    try {
      const res: any = await $api('/api/v1/admin/commerce/pos/search', {
        method: 'POST',
        body: params
      })
      return res
    } catch (e) {
      return { success: false, data: [], nextCursor: null, autoAdd: false }
    }
  }

  // Checkout
  const checkout = async (paymentMethod: string, warehouseId?: string, _amountGiven?: number, _discountAmount?: number, _note?: string) => {
    if (cart.value.length === 0) return

    loading.value = true
    try {
      const finalWarehouseId = warehouseId || cart.value[0]?.warehouseId
      const payload = {
        items: cart.value.map(i => ({
          itemId: i.itemId,
          variantId: i.variantId,
          quantity: i.quantity,
          price: i.price
        })),
        customerId: currentCustomer.value,
        paymentMethod,
        warehouseId: finalWarehouseId,
        amountGiven: _amountGiven,
        discountAmount: _discountAmount ?? discountAmount.value,
        note: _note ?? note.value
      }
      const res: any = await $api('/api/v1/admin/commerce/pos/checkout', {
        method: 'POST',
        body: payload
      })
      if (res.success) {
        toast.add({ title: t('pos.checkout_success') })
        clearCart()
        return res.data
      }
    } catch (error: any) {
      toast.add({ title: t('common.error'), description: error.message, color: 'error' })
    } finally {
      loading.value = false
    }
  }

  // Barcode Listener
  const useBarcodeScanner = (getWarehouseId?: () => string) => {
    let buffer = ''
    let lastKeyTime = Date.now()

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return

      const now = Date.now()
      if (now - lastKeyTime > 100) {
        buffer = ''
      }
      lastKeyTime = now

      if (e.key === 'Enter') {
        if (buffer.length > 2) {
          handleScan(buffer)
          buffer = ''
        }
      } else if (e.key.length === 1) {
        buffer += e.key
      }
    }

    const handleScan = async (code: string) => {
      loading.value = true
      try {
        const warehouseId = getWarehouseId ? getWarehouseId() : undefined
        const res = await posSearch({ q: code, warehouseId })

        if (res.success && res.data?.length > 0) {
          const item = res.data[0]
          if (res.autoAdd) {
            addToCartFlattened(item, 1, warehouseId)
            toast.add({ title: t('pos.added_to_cart') + `: ${item.sku}` })
          } else {
            if (item.barcode === code || item.sku === code) {
              addToCartFlattened(item, 1, warehouseId)
              toast.add({ title: t('pos.added_to_cart') + `: ${item.sku}` })
            }
          }
        }
      } catch (e: any) {
        toast.add({ title: 'Item not found', description: code, color: 'error' })
      } finally {
        loading.value = false
      }
    }

    onMounted(() => window.addEventListener('keydown', onKeyDown))
    onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
  }

  const cartTotal = computed(() => {
    return cart.value.reduce((acc, item) => acc + (item.price * item.quantity), 0)
  })

  return {
    cart,
    currentCustomer,
    discountAmount,
    note,
    loading,
    addToCart,
    addToCartFlattened,
    removeFromCart,
    clearCart,
    checkout,
    cartTotal,
    hasAvailableStock,
    useBarcodeScanner,
    posSearch
  }
}
