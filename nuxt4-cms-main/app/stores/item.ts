export const useItemStore = defineStore('items', () => {
  // State
  const items = ref<Models.Item[]>([])
  const pagination = ref({
    cursor: null as any,
    limit: 20
  })
  const canLoadMore = ref(true)
  const item = ref<Models.Item | null>(null)

  // Keep duplicateData in store for persisting across navigation (list -> create)
  const duplicateData = ref<Models.Item | null>(null)

  const loading = reactive({
    list: false,
    item: false,
    action: false
  })

  // Actions
  const addItems = (_items: Models.Item[]) => {
    // Filter duplicates to be safe
    const existingIds = new Set(items.value.map(p => p._id))
    const newItems = _items.filter((p) => p._id && !existingIds.has(p._id))
    items.value.push(...newItems)
  }

  const removeItems = (ids: string[]) => {
    items.value = items.value.filter(p => !p._id || !ids.includes(p._id))
  }

  const updateItem = (id: string, _item: Models.Item) => {
    if (item.value && item.value._id === id) {
      item.value = _item
    }
    const index = items.value.findIndex(p => p._id === id)
    if (index !== -1) {
      items.value[index] = _item
    }
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  return {
    // State
    items,
    pagination,
    canLoadMore,
    item,
    duplicateData,
    loading,

    // Actions
    addItems,
    removeItems,
    updateItem,
    clearDuplicateData
  }
})
