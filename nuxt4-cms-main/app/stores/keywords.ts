export const useKeywordsStore = defineStore('keywords', () => {
  // State
  const keywords = useLocalStorage<Models.Keywords[]>('admin-keywords-options', []) // Options/Autocompletes
  const keywordsList = useLocalStorage<Models.Keywords[]>('admin-keywords-list', []) // Admin Table List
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

  // Duplicate/Copy State
  const duplicateData = ref<Models.Keywords | null>(null)

  // Actions (State Mutations)
  const setKeywords = (items: Models.Keywords[]) => {
    const existingIds = new Set(keywords.value.map(k => k._id))
    const newItems = items.filter((k: any) => !existingIds.has(k._id))
    keywords.value = [...keywords.value, ...newItems]
    loaded.value = true
  }

  const setKeywordsList = (items: Models.Keywords[]) => {
    keywordsList.value = items
  }

  const addKeywordsList = (items: Models.Keywords[]) => {
    const existingIds = new Set(keywordsList.value.map(k => k._id))
    const newItems = items.filter((k: any) => !existingIds.has(k._id))
    keywordsList.value = [...newItems, ...keywordsList.value]
  }

  const removeKeywords = (ids: string[]) => {
    keywordsList.value = keywordsList.value.filter(k => !ids.includes(k._id as string))
    keywords.value = keywords.value.filter(k => !ids.includes(k._id as string))
  }

  const updateKeywordItem = (id: string, item: Models.Keywords) => {
    const idx = keywordsList.value.findIndex(k => k._id === id)
    if (idx !== -1) keywordsList.value[idx] = item

    const optIdx = keywords.value.findIndex(k => k._id === id)
    if (optIdx !== -1) keywords.value[optIdx] = item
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

  const setDuplicateData = (data: Models.Keywords) => {
    duplicateData.value = JSON.parse(JSON.stringify(data))
  }

  const clearDuplicateData = () => {
    duplicateData.value = null
  }

  // Helper for options (Getters replacement)
  const tagOptions = computed(() => keywords.value.filter(k => k.type === 'tag'))
  const keywordOptions = computed(() => keywords.value.filter(k => k.type === 'keyword'))

  return {
    keywords,
    keywordsList,
    pagination,
    canLoadMore,
    loading,
    loaded,
    duplicateData,

    setKeywords,
    setKeywordsList,
    addKeywordsList,
    removeKeywords,
    updateKeywordItem,
    setPagination,
    setCanLoadMore,
    setLoading,
    setDuplicateData,
    clearDuplicateData,

    tagOptions,
    keywordOptions
  }
})
