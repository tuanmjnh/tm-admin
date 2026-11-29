export const useItemCategoryStore = defineStore('item-category', () => {
  const { getLocalizedValue } = useContentLocale()
  // State
  const categories = ref<Models.ItemCategory[]>([])
  const loading = reactive({
    list: false,
    action: false,
    item: false
  })
  const duplicateData = ref<Models.ItemCategory | null>(null)

  // Actions
  const setCategories = (items: Models.ItemCategory[]) => {
    categories.value = items
  }

  const addCategory = (item: Models.ItemCategory) => {
    categories.value.push(item)
  }

  const updateCategory = (id: string, item: Models.ItemCategory) => {
    const index = categories.value.findIndex(c => c._id === id)
    if (index !== -1) {
      categories.value[index] = item
    }
  }

  const removeCategories = (ids: string[]) => {
    categories.value = categories.value.filter(c => !ids.includes(c._id as string))
  }

  const setLoading = (key: keyof typeof loading, val: boolean) => {
    loading[key] = val
  }

  const setDuplicateData = (data: Models.ItemCategory) => {
    duplicateData.value = JSON.parse(JSON.stringify(data))
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  const treeCategories = computed(() => {
    return listToTree(categories.value)
  })

  const getCategoryLabel = (cat: any) => {
    if (!cat) return '-'
    if (typeof cat === 'object') return getLocalizedValue(cat.title) || cat._id || '-'
    const found = categories.value.find((c: any) => c._id === cat)
    return getLocalizedValue(found?.title) || cat
  }

  return {
    categories,
    loading,
    duplicateData,

    setCategories,
    addCategory,
    updateCategory,
    removeCategories,
    setLoading,
    setDuplicateData,
    clearDuplicateData,
    treeCategories,
    getCategoryLabel
  }
})
