import { defineStore } from 'pinia'

export const useContentCategoryStore = defineStore('ContentCategory', () => {
  // State
  const categories = ref<Models.ContentCategory[]>([])
  const loading = reactive({
    list: false,
    action: false,
    item: false
  })
  const duplicateData = ref<Models.ContentCategory | null>(null)

  // Actions
  const setCategories = (items: Models.ContentCategory[]) => {
    categories.value = items
  }

  const addCategory = (item: Models.ContentCategory) => {
    categories.value.push(item)
  }

  const updateCategory = (id: string, item: Models.ContentCategory) => {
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

  const setDuplicateData = (data: Models.ContentCategory) => {
    duplicateData.value = JSON.parse(JSON.stringify(data))
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  const treeCategories = computed(() => {
    return listToTree(categories.value)
  })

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

    treeCategories
  }
})
