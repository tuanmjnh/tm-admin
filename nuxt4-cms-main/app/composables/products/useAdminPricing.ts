export const useAdminPricing = () => {
  // State
  const activeConfigId = useState<string | null>('pricing-active-config-state', () => {
    const cookie = useCookie('pricing-active-config')
    return cookie.value || null
  })

  const configType = 'item_pricing'
  const items = useState<any[]>('pricing-items', () => [])
  const pagination = useState('pricing-pagination', () => ({
    cursor: null as string | number | null,
    limit: 20,
    canLoadMore: true,
    total: 0
  }))
  const loading = useState('pricing-loading', () => false)

  const { items: configs } = useSystemData()
  const activeConfig = computed(() => configs.value.find((c: any) => c._id === activeConfigId.value))

  const setActiveConfig = (id: string | null) => {
    activeConfigId.value = id
    const cookie = useCookie('pricing-active-config', { maxAge: 60 * 60 * 24 * 365 })
    cookie.value = id
  }

  const statusDefault = ['published', 'draft']

  /* Fetch Data */
  const fetchItems = async (params: any, reset = false) => {
    if (loading.value && !reset) return
    if (!reset && !pagination.value.canLoadMore) return

    if (reset) {
      pagination.value.cursor = null
      items.value = []
      pagination.value.canLoadMore = true
    }

    loading.value = true
    try {
      const res = await $api<any>('/api/v1/admin/products/pricing', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      const newItems: any[] = []
      if (reset) {
        items.value = res.data
        newItems.push(...res.data)
      } else {
        // Filter out duplicates
        const existingIds = new Set(items.value.map((i: any) => i._id))
        res.data.forEach((item: any) => {
          if (!existingIds.has(item._id)) {
            newItems.push(item)
            items.value.push(item)
          }
        })
      }

      pagination.value.cursor = res.nextCursor
      pagination.value.canLoadMore = !!res.nextCursor

      // If we got a valid cursor but added no new items (all duplicates),
      // we must fetch again to avoid getting stuck, unless we are resetting.
      if (!reset && res.data.length > 0 && newItems.length === 0 && res.nextCursor) {
        loading.value = false // Release lock
        return fetchItems(params, false) // Recursive fetch
      }
    } catch (e: any) {
      console.error(e)
    } finally {
      loading.value = false
    }
  }

  /* View Mode */
  const viewMode = computed<'default' | 'prices'>(() => {
    return activeConfig.value?.group === 'prices' ? 'prices' : 'default'
  })

  /* Transformation Logic */
  const formattedItems = computed(() => {
    if (!activeConfig.value || !items.value) return []

    const mode = viewMode.value
    const priceColumns = activeConfig.value.meta?.price_columns || []

    return items.value.flatMap((item: any) => {
      // 1. DEFAULT MODE
      // List products normally.
      if (mode === 'default') {
        return [{
          _id: item._id,
          itemId: item._id,

          type: item.type,
          thumbnail: item.thumbnail,
          title: item.title,
          sku: item.sku,

          // Display logic handled in UI for variable items
          // For simple items, these exist. For variable, they might be representative or null.
          basePrice: item.basePrice,
          salePrice: item.salePrice,
          stock: item.stock,
          createdAt: item.createdAt,

          _isVariant: false,
          _hasVariants: item.type === 'variable',
          original: item
        }]
      }

      // 2. PRICE MODE (Flattened)
      // Flatten all variants to rows.
      // Handle dynamic "Price Type" columns logic here if needed, or pass data through.

      // Helper to generate a row
      const createRow = (source: any, isVariant: boolean, parent: any = null) => {
        const row: any = {
          _id: source._id,
          itemId: parent ? parent._id : source._id,
          type: parent ? parent.type : source.type,

          thumbnail: source.thumbnail || parent?.thumbnail, // Inherit image if variant missing
          title: parent ? parent.title : source.title, // Always use Item Title? Or Variant Name? UI Usually shows Item Title + Variant Badge
          variantTitle: isVariant ? source.title : null, // If using option Labels

          sku: source.sku || (parent ? parent.sku : ''),
          stock: source.stock ?? (parent ? parent.stock : 0),
          salePrice: source.salePrice,

          _isVariant: isVariant,
          _hasVariants: source.type === 'variable',
          original: source,
          parent: parent,
          createdAt: source.createdAt || parent?.createdAt
        }

        // Price Logic
        // Base Price (Standard)
        row.basePrice = (source.basePrice !== undefined && source.basePrice !== null && source.basePrice !== 0)
          ? source.basePrice
          : (parent ? parent.basePrice : 0)

        // Dynamic Prices (from price_columns)
        // Ensure 'prices' array exists on source (or parent)
        // Structure: prices: [{ k: 'wholesale', v: 100 }, ...]
        priceColumns.forEach((pType: string) => {
          const pVal = source.prices?.find((p: any) => p.k === pType)?.v
          if (pVal !== undefined && pVal !== null) {
            row[pType] = pVal
          } else if (parent) {
            // Inherit from parent if variable doesn't have specific price
            const parentPVal = parent.prices?.find((p: any) => p.k === pType)?.v
            row[pType] = parentPVal
          }
        })

        // Attributes (if needed for display)
        if (isVariant && source.attributes) {
          source.attributes.forEach((attr: any) => {
            row[`attr_${attr.k}`] = attr.v
          })
        }

        return row
      }

      // Process
      return [createRow(item, false)]
    })
  })

  return {
    configType,
    statusDefault,
    activeConfigId,
    activeConfig,
    items,
    formattedItems,
    viewMode,
    pagination,
    loading,
    setActiveConfig,
    fetchItems
  }
}
