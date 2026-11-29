export const useItemCategoryAttributesStore = defineStore('item-category-attributes', () => {
  // State
  const data = ref<Models.Attribute[]>([])

  // Management State (for Admin Table)
  const list = ref<Models.Attribute[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 20
  })
  const canLoadMore = ref(true)
  const loading = reactive({
    list: false,
    item: false,
    action: false,
    options: false
  })

  const loaded = ref(false)
  const duplicateData = ref<Models.Attribute | null>(null)

  // Actions
  const setList = (items: Models.Attribute[]) => {
    list.value = items
  }

  const addList = (items: Models.Attribute[]) => {
    const existingIds = new Set(list.value.map(p => p._id))
    const newItems = items.filter((p: any) => !existingIds.has(p._id))
    list.value.push(...newItems)
  }

  const setAttributes = (items: Models.Attribute[]) => {
    data.value = items
    loaded.value = true
  }

  const addAttributeToList = (item: Models.Attribute) => {
    list.value.push(item)
  }

  const updateAttributeItem = (id: string, item: Models.Attribute) => {
    // Update list
    const idx = list.value.findIndex(a => a._id === id)
    if (idx !== -1) list.value[idx] = item

    // Update data cache
    const dIdx = data.value.findIndex(a => a._id === id)
    if (dIdx !== -1) data.value[dIdx] = item
  }

  const removeAttributes = (ids: string[]) => {
    list.value = list.value.filter(a => !ids.includes(a._id as string))
    data.value = data.value.filter(a => !ids.includes(a._id as string))
  }

  const setPagination = (val: { cursor: any, limit: number }) => {
    pagination.value = val
  }

  const setCanLoadMore = (val: boolean) => {
    canLoadMore.value = val
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const setDuplicateData = (data: Models.Attribute) => {
    duplicateData.value = JSON.parse(JSON.stringify(data))
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  return {
    data,
    list,
    pagination,
    canLoadMore,
    loading,
    loaded,
    duplicateData,

    setList,
    addList,
    setAttributes,
    addAttributeToList,
    updateAttributeItem,
    removeAttributes,
    setPagination,
    setCanLoadMore,
    setLoading,
    setDuplicateData,
    clearDuplicateData
  }
})
