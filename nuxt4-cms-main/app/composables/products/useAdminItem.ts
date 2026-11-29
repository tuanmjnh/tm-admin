import { storeToRefs } from 'pinia'
import { type ItemInput, type ItemVariantInput, createItemSchema } from '~~/shared/schemas/item'
import { exportToCsv, exportToJson } from '~~/shared/utils/helper'

type ItemFormState = ItemInput & {
  variants: ItemVariantInput[]
}

export const useAdminItem = () => {
  const store = useItemStore()
  const { items, pagination, loading, canLoadMore, item, duplicateData } = storeToRefs(store)
  const toast = useToast()
  const { t } = useI18n()
  const { currentRights } = usePermission('/products/items')
  const { initLocalizedField, initLocalizedArrayField, getLocalizedValue } = useContentLocale()
  const { user } = useAuth()
  const tenantId = computed(() => user.value?.tenantId || 'default')
  const { getOptionsList } = useSystemData()
  const { imageStorageMode } = useSystemConfig()
  const { formatDate } = useDateTime()
  const schema = createItemSchema(t)
  const { formatDuplicateTitle } = useDuplicateData()

  const generateSku = (mainSku?: string, attributes?: { k: string, v: any }[]) => {
    if (mainSku && attributes?.length) {
      const suffix = attributes.map((a: any) => String(a.v)).join('-')
      return `${mainSku}-${suffix}`.toUpperCase()
    }
    if (mainSku) return `${mainSku}_COPY`.toUpperCase()
    const random = Math.random().toString(36).substring(2, 10).toUpperCase()
    return `SKU-${random}`
  }

  const getUomLabel = (code?: string) => {
    if (!code) return '-'
    const uomList = getOptionsList('uom')
    const uom = uomList.find((u: any) => u.code === code)
    return getLocalizedValue(uom?.title) || code
  }

  const getTotalStock = (item: Models.Item) => {
    if (item.type === 'simple') return item.stock || 0
    if (item.variants && item.variants.length > 0) {
      return item.variants.reduce((sum, v) => sum + (v.stock || 0), 0)
    }
    return item.stock || 0
  }

  const getTotalReserved = (item: Models.Item) => {
    if (item.type === 'simple') return item.reserved || 0
    if (item.variants && item.variants.length > 0) {
      return item.variants.reduce((sum, v) => sum + (v.reserved || 0), 0)
    }
    return item.reserved || 0
  }

  const defaultItem: ItemFormState = {
    title: initLocalizedField(),
    slug: initLocalizedField(),
    fullPath: initLocalizedField(),
    tenantId: tenantId.value,
    description: initLocalizedField(),
    display: {
      flags: [],
      priority: 0,
      showOnHome: true
    },
    type: 'simple',
    status: 'draft',
    basePrice: 0,
    salePrice: 0,
    lastImportPrice: 0,
    stock: 0,
    manageStock: true,
    shipping: {
      weight: 0,
      length: 0,
      width: 0,
      height: 0
    },

    attributes: [],
    options: [],

    categories: [],
    tags: [],
    thumbnail: null,
    gallery: [],
    seo: {
      title: initLocalizedField(),
      description: initLocalizedField(),
      keywords: initLocalizedArrayField(),
      image: null,
      ogType: 'product',
      robots: 'index, follow'
    },
    // Add other fields to satisfy ItemInput if strict
    isActive: true,
    views: 0,
    sales: 0,
    sort: 0,
    sku: '',
    shortDesc: initLocalizedField(),
    hasImei: false,
    imeiItems: [],
    barcode: undefined,
    qrCode: undefined,
    variants: [],
    prices: [],
    supplierPrices: []
  }

  // const { formatDuplicateTitle } = useDuplicateData()

  const getInitialFormData = (): ItemFormState => {
    if (duplicateData.value) {
      const newVal = duplicateData.value
      // Manual construction to handle shallow copies and specific overrides
      const data = {
        ...defaultItem,
        ...newVal,
        _id: undefined, // Clear ID
        title: formatDuplicateTitle(newVal.title),
        slug: initLocalizedField(), // Reset slug
        fullPath: initLocalizedField(),
        tenantId: newVal.tenantId || tenantId.value,
        description: newVal.description || initLocalizedField(),
        seo: {
          ...newVal.seo,
          title: newVal.seo?.title || initLocalizedField(),
          description: newVal.seo?.description || initLocalizedField(),
          keywords: newVal.seo?.keywords || initLocalizedArrayField(),
          image: newVal.seo?.image || null
        },
        shipping: newVal.shipping || { weight: 0, length: 0, width: 0, height: 0 },
        sku: generateSku(newVal.sku),
        status: 'draft',
        variants: [] as ItemVariantInput[]
      }

      if (newVal.variants) {
        data.variants = newVal.variants.map((v: any) => ({
          ...v,
          _id: undefined,
          sku: generateSku(data.sku, v.attributes)
        }))
      }

      store.clearDuplicateData()
      return JSON.parse(JSON.stringify(data))
    }

    // Default case for new item
    const initialData = JSON.parse(JSON.stringify(defaultItem))
    initialData.sku = ''
    return initialData
  }

  const getItemFormData = (imgItem: any): ItemFormState => {
    if (!imgItem) return JSON.parse(JSON.stringify(defaultItem))

    const newVal = JSON.parse(JSON.stringify(imgItem))

    const titleVal = newVal.title || (newVal as any).name

    return {
      ...defaultItem, // Ensure all fields sort of exist
      ...newVal,
      title: { ...initLocalizedField(), ...(typeof titleVal === 'string' ? { en: titleVal, vi: titleVal } : titleVal || {}) },
      slug: { ...initLocalizedField(), ...(typeof newVal.slug === 'string' ? { en: newVal.slug, vi: newVal.slug } : newVal.slug || {}) },
      fullPath: { ...initLocalizedField(), ...(newVal.fullPath || {}) },
      tenantId: newVal.tenantId || tenantId.value,
      description: { ...initLocalizedField(), ...(typeof newVal.description === 'string' ? { en: newVal.description, vi: newVal.description } : newVal.description || {}) },
      type: newVal.type as Models.ItemType,
      status: newVal.status as StatusType,
      basePrice: newVal.basePrice || (newVal as any).base_price || 0,
      salePrice: newVal.salePrice || 0,
      sku: newVal.sku || '',
      stock: newVal.stock || 0,
      manageStock: newVal.manageStock ?? true,
      tags: newVal.tags ? newVal.tags.map((t: any) => typeof t === 'string' ? t : t.title) : [],
      categories: Array.isArray(newVal.categories) ? newVal.categories.map((c: any) => typeof c === 'string' ? c : c._id) : [],
      attributes: newVal.attributes || [],
      options: newVal.options || [],
      variants: Array.isArray(newVal.variants)
        ? newVal.variants.map((v: any) => ({
            ...v,
            supplierPrices: Array.isArray(v.supplierPrices)
              ? v.supplierPrices.map((sp: any) => ({
                  ...sp,
                  supplierId: typeof sp.supplierId === 'object' && sp.supplierId ? (sp.supplierId._id || sp.supplierId) : sp.supplierId
                }))
              : []
          }))
        : [],
      supplierPrices: Array.isArray(newVal.supplierPrices)
        ? newVal.supplierPrices.map((sp: any) => ({
            ...sp,
            supplierId: typeof sp.supplierId === 'object' && sp.supplierId ? (sp.supplierId._id || sp.supplierId) : sp.supplierId
          }))
        : [],
      thumbnail: newVal.thumbnail || null,
      gallery: newVal.gallery || [],
      seo: {
        ...newVal.seo,
        title: newVal.seo?.title || initLocalizedField(),
        description: newVal.seo?.description || initLocalizedField(),
        keywords: newVal.seo?.keywords || initLocalizedArrayField(),
        image: newVal.seo?.image || null
      },
      shipping: newVal.shipping || { weight: 0, length: 0, width: 0, height: 0 }
    }
  }

  const fetchList = async (params: any, reset = false) => {
    if (loading.value.list && !reset) return
    if (!canLoadMore.value && !reset) return

    if (reset) {
      store.pagination = { cursor: null, limit: pagination.value.limit }
      store.canLoadMore = true
    }

    store.loading.list = true
    try {
      const res = await $api<IApiResponse<Models.Item[]>>('/api/v1/admin/products/items/list', {
        method: 'POST',
        body: {
          ...params,
          cursor: pagination.value.cursor,
          limit: pagination.value.limit
        }
      })

      if (res.data) {
        const items = res.data

        if (reset) {
          store.items = items
        } else {
          store.addItems(items)
        }

        store.pagination = { cursor: res.nextCursor, limit: pagination.value.limit }
        store.canLoadMore = !!res.nextCursor
      }
    } catch (e: any) {
      toast.add({ title: t('common.error'), description: e.message, color: 'error' })
    } finally {
      store.loading.list = false
    }
  }

  const fetchItem = async (id: string) => {
    store.loading.item = true
    try {
      const res = await $api<IApiResponse<Models.Item>>(`/api/v1/admin/products/items/${id}`)
      store.item = res.data
      return store.item
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return null
    } finally {
      store.loading.item = false
    }
  }

  const preparePayload = (data: any) => {
    // Process basic image fields
    const processed = {
      ...data,
      thumbnail: formatImage(data.thumbnail, imageStorageMode.value),
      // Map gallery to strip extra metadata (public_id, format, etc.)
      gallery: Array.isArray(data.gallery) ? data.gallery.map((g: any) => ({
        url: g.url || (typeof g === 'string' ? g : ''),
        title: g.title || initLocalizedField(),
        excerpt: g.excerpt || initLocalizedField(),
        badge: g.badge || initLocalizedField(),
        link: g.link || '',
        sort: typeof g.sort === 'number' ? g.sort : 0
      })) : [],
      attributes: data.attributes?.filter((a: any) => a.k && a.k.trim() && a.v && a.v.trim()) || [],
      options: data.options || []
    }

    // Handle Variants
    if (processed.type === 'variable' && Array.isArray(processed.variants) && processed.variants.length > 0) {
      processed.variants = processed.variants.map((v: any) => ({
        ...v,
        thumbnail: formatImage(v.thumbnail, imageStorageMode.value)
      }))

      // Calculate root prices (lowest of variants)
      const basePrices = processed.variants.map((v: any) => v.basePrice || 0).filter((p: number) => p > 0)
      const salePrices = processed.variants.map((v: any) => v.salePrice || v.basePrice || 0).filter((p: number) => p > 0)

      if (basePrices.length > 0) {
        processed.basePrice = Math.min(...basePrices)
      }
      if (salePrices.length > 0) {
        processed.salePrice = Math.min(...salePrices)
      }
    } else if (Array.isArray(processed.variants)) {
      processed.variants = processed.variants.map((v: any) => ({
        ...v,
        thumbnail: formatImage(v.thumbnail, imageStorageMode.value)
      }))
    }

    // Handle SEO image
    if (processed.seo) {
      processed.seo = {
        ...processed.seo,
        image: formatImage(processed.seo.image, imageStorageMode.value)
      }
    }

    return processed
  }

  const createItem = async (payload: ItemInput) => {
    if (!currentRights.value.create) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.loading.action = true
    try {
      const body = preparePayload(payload)
      await $api<IApiResponse<Models.Item>>('/api/v1/admin/products/items', {
        method: 'POST',
        body
      })
      toast.add({ title: t('success.create') })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.loading.action = false
    }
  }

  const updateItem = async (id: string, payload: Models.Item) => {
    if (!currentRights.value.edit) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.loading.action = true
    try {
      const body = preparePayload(payload)
      const res = await $api<IApiResponse<Models.Item>>(`/api/v1/admin/products/items/${id}`, {
        method: 'PUT',
        body
      })
      const savedItem = res.data

      store.updateItem(id, savedItem)

      toast.add({ title: t('success.update') })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.loading.action = false
    }
  }

  const toggleTrashItem = async (ids: string[], isDeleted: boolean) => {
    if (isDeleted && !currentRights.value.trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    if (!isDeleted && !(currentRights.value as any).trash) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.loading.action = true
    try {
      await $api('/api/v1/admin/products/items', {
        method: 'PATCH',
        body: { ids, isDeleted }
      })

      store.removeItems(ids)

      toast.add({ title: t(isDeleted ? 'success.trash' : 'success.restore'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.loading.action = false
    }
  }

  const deleteItem = async (ids: string[]) => {
    if (!currentRights.value.delete) {
      toast.add({ title: t('error.no_permission'), color: 'error' })
      return false
    }
    store.loading.action = true
    try {
      await $api('/api/v1/admin/products/items', {
        method: 'DELETE',
        body: { ids }
      })

      store.removeItems(ids)

      toast.add({ title: t('success.permanent'), color: 'success' })
      return true
    } catch (e: any) {
      // handled toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      return false
    } finally {
      store.loading.action = false
    }
  }

  const checkExist = async (criteria: { sku?: string | string[], barcode?: string | string[], slug?: Models.LocalizedString, excludeId?: string }) => {
    try {
      const res = await $api<IApiResponse<{ sku: boolean, barcode: boolean, slug: boolean }>>('/api/v1/admin/products/items/check', {
        method: 'POST',
        body: criteria
      })
      return res.data
    } catch (error) {
      console.error(error)
      return { sku: false, barcode: false, slug: false }
    }
  }

  const validateField = async (field: 'sku' | 'barcode', value: string, currentItem?: any, state?: any) => {
    if (!value) return null

    // 1. Internal Collision Check (with other variants/main product in current form)
    if (state) {
      const allValuesInForm = [state.sku, ...(state.variants?.map((v: any) => v[field]) || [])].filter(Boolean)
      const matches = allValuesInForm.filter(v => v === value)
      if (matches.length > 0) {
        return t(`error.duplicate_internal_${field}`)
      }
    }

    // 2. Database/Global Check
    const exists = await checkExist({
      [field]: [value],
      excludeId: currentItem?._id
    })

    if (exists?.[field]) {
      return t(`error.exist_${field}`)
    }

    return null
  }

  const validate = async (opts: any): Promise<any[]> => {
    const errors: any[] = []
    const state = opts?.state || opts
    if (!state) return errors

    // 1. Internal Collision Check (Same form)
    const allSkus = [state.sku, ...(state.variants?.map((v: any) => v.sku) || [])].filter(Boolean)
    if (allSkus.length !== new Set(allSkus).size) {
      errors.push({ name: 'sku', message: t('error.duplicate_internal_sku') || 'Duplicate SKU in product or variants' })
    }

    const allBarcodes = [state.barcode, ...(state.variants?.map((v: any) => v.barcode) || [])].filter(Boolean)
    if (allBarcodes.length !== new Set(allBarcodes).size) {
      errors.push({ name: 'barcode', message: t('error.duplicate_internal_barcode') || 'Duplicate Barcode in product or variants' })
    }

    // 2. Global Uniqueness Check (Database)
    if (allSkus.length > 0 || allBarcodes.length > 0 || state.slug) {
      const exists = await checkExist({
        sku: allSkus,
        barcode: allBarcodes,
        slug: state.slug,
        excludeId: state._id || item.value?._id
      })

      if (exists?.sku) {
        errors.push({
          name: 'sku',
          message: t('error.exist_sku')
        })
      }
      if (exists?.barcode) {
        errors.push({
          name: 'barcode',
          message: t('error.exist_barcode')
        })
      }
      if (exists?.slug) {
        errors.push({
          name: 'slug',
          message: t('error.exist_slug')
        })
      }
    }
    return errors
  }

  return {
    items,
    pagination,
    loading,
    item,
    canLoadMore,
    duplicateData,
    schema,
    validate,
    validateField,

    getInitialFormData,
    getItemFormData,

    fetchList,
    fetchItem,
    createItem,
    updateItem,
    toggleTrashItem,
    deleteItem,
    checkExist,
    getUomLabel,
    getTotalStock,
    getTotalReserved,
    generateSku,

    fetchSerials: async (params: { itemId: string, variantId?: string, status?: string }) => {
      try {
        const res = await $api<IApiResponse<any[]>>('/api/v1/admin/products/items/serials', {
          params
        })
        return res.data || []
      } catch (e: any) {
        console.error('Error fetching serials:', e)
        return []
      }
    },

    setDuplicateData: (data: Models.Item) => store.duplicateData = JSON.parse(JSON.stringify(data)),
    clearDuplicateData: store.clearDuplicateData,

    exportData: async (format: 'csv' | 'json', params: any = {}) => {
      if (!currentRights.value.export) {
        toast.add({ title: t('error.no_permission'), color: 'error' })
        return
      }
      try {
        // Fetch all data matching params, but with a large limit for export
        const res = await $api<IApiResponse<Models.Item[]>>('/api/v1/admin/products/items/list', {
          method: 'POST',
          body: {
            ...params,
            limit: 5000, // Large enough for most exports
            cursor: null
          }
        })
        const data = res.data || []
        const filename = `items_export_${formatDate(new Date()).replace(/\//g, '-')}`

        if (format === 'json') {
          exportToJson(filename, data)
          return
        }

        // CSV Export
        const headers = [
          'sku', 'title', 'barcode', 'basePrice', 'salePrice',
          'stock', 'manageStock', 'categories', 'tags', 'status',
          'description', 'shortDesc', 'attributes'
        ]

        const rows = data.map(item => [
          item.sku || '',
          JSON.stringify(item.title || {}),
          item.barcode || '',
          item.basePrice || 0,
          item.salePrice || 0,
          getTotalStock(item),
          item.manageStock ? 'true' : 'false',
          (item.categories as any[])?.map((c: any) => typeof c === 'string' ? c : (c.slug?.vi || c._id)).join(',') || '',
          (item.tags as any[])?.join(',') || '',
          item.status || 'draft',
          JSON.stringify(item.description || {}),
          JSON.stringify(item.shortDesc || {}),
          item.attributes?.map((a: any) => `${a.k}=${a.v}`).join('|') || ''
        ])

        exportToCsv(filename, headers, rows)
      } catch (e: any) {
        toast.add({ title: t('common.error'), description: e.message, color: 'error' })
      }
    }
  }
}
